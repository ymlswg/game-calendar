use std::{cell::RefCell, collections::HashMap};
use windows::{
    core::Interface,
    System::DispatcherQueueController,
    Win32::{
        Foundation::HWND,
        Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_USE_HOSTBACKDROPBRUSH},
        System::WinRT::{
            Composition::ICompositorDesktopInterop, CreateDispatcherQueueController,
            DispatcherQueueOptions, DQTAT_COM_STA, DQTYPE_THREAD_CURRENT,
        },
    },
    UI::Composition::{Compositor, ContainerVisual, Desktop::DesktopWindowTarget},
};
use windows_numerics::{Vector2, Vector3};

// All compositor objects belong to the widget's UI thread. Unlike a whole-window
// system backdrop, each visual has its own rounded clip, leaving gaps untouched.
struct PanelGlass {
    compositor: Compositor,
    root: ContainerVisual,
    _target: DesktopWindowTarget,
    _queue: DispatcherQueueController,
}

thread_local! {
    static GLASS: RefCell<HashMap<isize, PanelGlass>> = RefCell::new(HashMap::new());
}

pub fn initialize(hwnd: HWND) -> windows::core::Result<()> {
    let existing = GLASS.with(|state| state.borrow().values().next().map(|glass| (glass._queue.clone(), glass.compositor.clone())));
    let (queue, compositor) = if let Some(existing) = existing { existing } else { (unsafe {
        CreateDispatcherQueueController(DispatcherQueueOptions {
            dwSize: std::mem::size_of::<DispatcherQueueOptions>() as u32,
            threadType: DQTYPE_THREAD_CURRENT,
            apartmentType: DQTAT_COM_STA,
        })?
    }, Compositor::new()?) };
    let enabled: i32 = 1;
    unsafe {
        DwmSetWindowAttribute(
            hwnd,
            DWMWA_USE_HOSTBACKDROPBRUSH,
            &enabled as *const _ as _,
            4,
        )?;
    }
    let interop: ICompositorDesktopInterop = compositor.cast()?;
    let target = unsafe { interop.CreateDesktopWindowTarget(hwnd, false)? };
    let root = compositor.CreateContainerVisual()?;
    target.SetRoot(&root)?;
    GLASS.with(|state| {
        state.borrow_mut().insert(hwnd.0 as isize, PanelGlass {
            compositor,
            root,
            _target: target,
            _queue: queue,
        });
    });
    Ok(())
}

pub fn update(
    hwnd: HWND,
    size: tauri::PhysicalSize<u32>,
    scale: f64,
    rects: &[super::PanelRect],
) -> windows::core::Result<()> {
    GLASS.with(|state| {
        let state = state.borrow();
        let Some(glass) = state.get(&(hwnd.0 as isize)) else {
            return Ok(());
        };
        let children = glass.root.Children()?;
        children.RemoveAll()?;
        let modal = [super::PanelRect {
            x: 6.0,
            y: 6.0,
            width: (size.width as f64 / scale - 12.0).max(1.0),
            height: (size.height as f64 / scale - 12.0).max(1.0),
        }];
        for rect in if rects.is_empty() { &modal } else { rects } {
            let dimensions = Vector2 {
                X: (rect.width * scale) as f32,
                Y: (rect.height * scale) as f32,
            };
            let geometry = glass.compositor.CreateRoundedRectangleGeometry()?;
            geometry.SetSize(dimensions)?;
            geometry.SetCornerRadius(Vector2 {
                X: (22.0 * scale) as f32,
                Y: (22.0 * scale) as f32,
            })?;
            let clip = glass
                .compositor
                .CreateGeometricClipWithGeometry(&geometry)?;
            let visual = glass.compositor.CreateSpriteVisual()?;
            visual.SetSize(dimensions)?;
            visual.SetOffset(Vector3 {
                X: (rect.x * scale) as f32,
                Y: (rect.y * scale) as f32,
                Z: 0.0,
            })?;
            visual.SetClip(&clip)?;
            visual.SetBrush(&glass.compositor.CreateHostBackdropBrush()?)?;
            children.InsertAtTop(&visual)?;
        }
        Ok(())
    })
}
