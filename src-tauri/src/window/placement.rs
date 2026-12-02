use super::{
    physical_pixels, sanitize_window_size, WindowState, DEFAULT_CALENDAR_WIDTH_DIP,
    DEFAULT_HEIGHT_DIP, DEFAULT_SIDEBAR_WIDTH_DIP, SPLIT_PLACEMENT_VERSION,
};
use tauri::PhysicalRect;

// Plan in one monitor's work area. Never ask the two windows to pick their own screen.
pub(super) fn on_primary(states: &mut [WindowState; 2], work: &PhysicalRect<i32, u32>, scale: f64) {
    let w = i64::from(work.size.width);
    let h = i64::from(work.size.height);
    let gap = i64::from(physical_pixels(12., scale));
    let margin = i64::from(physical_pixels(18., scale));
    let mut positions = [None; 2];
    let mut sizes = [(0, 0); 2];
    for (i, state) in states.iter_mut().enumerate() {
        if state.placement_version < SPLIT_PLACEMENT_VERSION {
            *state = WindowState {
                locked: state.locked,
                ..Default::default()
            };
        }
        sanitize_window_size(state, ["main", "sidebar"][i], scale);
        let width = state
            .width
            .unwrap_or_else(|| {
                physical_pixels(
                    [DEFAULT_CALENDAR_WIDTH_DIP, DEFAULT_SIDEBAR_WIDTH_DIP][i],
                    scale,
                )
            })
            .min(work.size.width);
        let height = state
            .height
            .unwrap_or_else(|| physical_pixels(DEFAULT_HEIGHT_DIP, scale))
            .min(work.size.height);
        sizes[i] = (i64::from(width), i64::from(height));
        state.width = Some(width);
        state.height = Some(height);
        state.placement_version = SPLIT_PLACEMENT_VERSION;
        positions[i] = state.x.zip(state.y).map(|(x, y)| {
            (
                i64::from(x) - i64::from(work.position.x),
                i64::from(y) - i64::from(work.position.y),
            )
        });
    }
    let [(mw, mh), (sw, sh)] = sizes;
    let fits = |i: usize| {
        positions[i]
            .is_some_and(|(x, y)| x >= 0 && y >= 0 && x + sizes[i].0 <= w && y + sizes[i].1 <= h)
    };
    if fits(0) && fits(1) {
        return;
    }

    let both_outside = !fits(0) && !fits(1);
    let mut placed = None;
    if both_outside {
        // Both panes moved with a former monitor. Preserve their arrangement if it fits.
        if let [Some((mx, my)), Some((sx, sy))] = positions {
            let min_dx = -mx.min(sx);
            let max_dx = w - (mx + mw).max(sx + sw);
            let min_dy = -my.min(sy);
            let max_dy = h - (my + mh).max(sy + sh);
            if min_dx <= max_dx && min_dy <= max_dy {
                let dx = 0i64.clamp(min_dx, max_dx);
                let dy = 0i64.clamp(min_dy, max_dy);
                placed = Some([(mx + dx, my + dy), (sx + dx, sy + dy)]);
            }
        }
    }
    let coords = placed.unwrap_or_else(|| {
        // Keep an on-screen pane exactly where the user left it.
        let anchor = if fits(1) { 1 } else { 0 };
        let other = 1 - anchor;
        let (aw, ah) = sizes[anchor];
        let (ow, oh) = sizes[other];
        let (ax, ay) = positions[anchor]
            .filter(|_| fits(anchor))
            .unwrap_or_else(|| {
                let x = if mw + sw + gap <= w {
                    w - margin - mw - gap - sw
                } else {
                    margin
                };
                (
                    x.clamp(0, w - aw),
                    (h - margin - mh.max(sh)).clamp(0, h - ah),
                )
            });
        let preferred = if other == 1 {
            ax + aw + gap
        } else {
            ax - ow - gap
        };
        let (x, y) = positions[other]
            .filter(|_| !both_outside)
            .unwrap_or((preferred, ay));
        let (mut x, mut y) = (x.clamp(0, w - ow), y.clamp(0, h - oh));
        if x < ax + aw && x + ow > ax && y < ay + ah && y + oh > ay {
            let right = w - ax - aw;
            let left = ax;
            if right >= ow && (other == 1 || left < ow) {
                x = ax + aw + gap.min(right - ow);
            } else if left >= ow {
                x = ax - ow - gap.min(left - ow);
            } else if ay >= oh {
                y = ay - oh - gap.min(ay - oh);
            } else if h - ay - ah >= oh {
                y = ay + ah + gap.min(h - ay - ah - oh);
            } else {
                // Both saved sizes cannot be shown side by side at this anchor.
                // Use the farthest corner to keep as much of each pane visible as possible.
                x = if ax + aw / 2 < w / 2 { w - ow } else { 0 };
                y = if ay + ah / 2 < h / 2 { h - oh } else { 0 };
            }
        }
        if anchor == 0 {
            [(ax, ay), (x, y)]
        } else {
            [(x, y), (ax, ay)]
        }
    });
    for (state, (x, y)) in states.iter_mut().zip(coords) {
        state.x = Some((x + i64::from(work.position.x)) as i32);
        state.y = Some((y + i64::from(work.position.y)) as i32);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri::{PhysicalPosition, PhysicalSize};

    fn screen(x: i32, y: i32, width: u32, height: u32) -> PhysicalRect<i32, u32> {
        PhysicalRect {
            position: PhysicalPosition::new(x, y),
            size: PhysicalSize::new(width, height),
        }
    }
    fn panel(x: i32, y: i32, width: u32, height: u32) -> WindowState {
        WindowState {
            x: Some(x),
            y: Some(y),
            width: Some(width),
            height: Some(height),
            placement_version: SPLIT_PLACEMENT_VERSION,
            locked: true,
        }
    }
    fn rect(s: &WindowState) -> (i32, i32, u32, u32) {
        (
            s.x.unwrap(),
            s.y.unwrap(),
            s.width.unwrap(),
            s.height.unwrap(),
        )
    }
    fn check_inside(states: &[WindowState; 2], work: &PhysicalRect<i32, u32>) {
        for s in states {
            let (x, y, w, h) = rect(s);
            assert!(x >= work.position.x && y >= work.position.y);
            assert!(
                i64::from(x) + i64::from(w)
                    <= i64::from(work.position.x) + i64::from(work.size.width)
            );
            assert!(
                i64::from(y) + i64::from(h)
                    <= i64::from(work.position.y) + i64::from(work.size.height)
            );
        }
    }

    #[test]
    fn user_positions_widths_and_gaps_survive_restart_or_replacement() {
        let work = screen(0, 0, 2560, 1392);
        let mut states = [panel(1536, 241, 500, 821), panel(2039, 192, 328, 945)];
        for _ in 0..2 {
            on_primary(&mut states, &work, 1.);
            assert_eq!(rect(&states[0]), (1536, 241, 500, 821));
            assert_eq!(rect(&states[1]), (2039, 192, 328, 945));
        }
        states[0] = panel(145, 410, 1250, 700);
        states[1] = panel(2050, 50, 390, 790);
        on_primary(&mut states, &work, 1.);
        assert_eq!(rect(&states[0]), (145, 410, 1250, 700));
        assert_eq!(rect(&states[1]), (2050, 50, 390, 790));
    }

    #[test]
    fn split_and_straddling_layouts_keep_in_bounds_pane_fixed() {
        let work = screen(45, 25, 1875, 1020);
        for x in [-2500, -370, 1750, 3300] {
            for s in [0, 1] {
                let mut states = [panel(1320, 90, 500, 700), panel(800, 290, 330, 525)];
                let fixed = rect(&states[1 - s]);
                states[s].x = Some(x);
                on_primary(&mut states, &work, 1.);
                assert_eq!(rect(&states[1 - s]), fixed);
                check_inside(&states, &work);
                let first = [rect(&states[0]), rect(&states[1])];
                on_primary(&mut states, &work, 1.);
                assert_eq!(first, [rect(&states[0]), rect(&states[1])]);
            }
        }
    }

    #[test]
    fn moving_both_from_secondary_preserves_relative_positions() {
        let work = screen(0, 0, 1920, 1024);
        for offset in [-2000, 2300] {
            let mut states = [
                panel(offset + 480, 170, 785, 625),
                panel(offset + 40, 73, 355, 818),
            ];
            on_primary(&mut states, &work, 1.);
            check_inside(&states, &work);
            assert_eq!(states[0].x.unwrap() - states[1].x.unwrap(), 440);
            assert_eq!(states[0].y.unwrap() - states[1].y.unwrap(), 97);
            assert_eq!(states[0].width, Some(785));
        }
    }

    #[test]
    fn first_launch_and_legacy_layout_use_primary_dpi_and_work_area() {
        let work = screen(80, 60, 2400, 1320);
        let mut states = [
            WindowState {
                locked: true,
                width: Some(2200),
                ..Default::default()
            },
            WindowState::default(),
        ];
        on_primary(&mut states, &work, 1.5);
        check_inside(&states, &work);
        assert_eq!(states[0].width, Some(750));
        assert_eq!(states[1].width, Some(480));
        assert_eq!(states[1].x.unwrap() - states[0].x.unwrap(), 768);
        assert!(states[0].locked);
    }

    #[test]
    fn temporary_small_display_does_not_destroy_preferences() {
        let saved = [panel(740, 70, 1250, 900), panel(2100, 130, 350, 850)];
        for work in [screen(0, 40, 800, 600), screen(0, 0, 2560, 1392)] {
            let mut states = saved.clone();
            on_primary(&mut states, &work, 1.);
            check_inside(&states, &work);
            if work.size.width == 2560 {
                assert_eq!(rect(&states[0]), rect(&saved[0]));
                assert_eq!(rect(&states[1]), rect(&saved[1]));
            }
        }
    }
}
