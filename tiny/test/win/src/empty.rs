//! An empty window with the same web view as the app and nothing else: what it takes to be seen is the floor under every start. It ends by itself after 20 seconds.
use tao::{dpi::LogicalSize, event::{Event, WindowEvent}, event_loop::{ControlFlow, EventLoop}, window::WindowBuilder};

/// `data`: the folder of the web view; a new one makes it a first start.
pub fn open(data: &str) -> ! {
    let events = EventLoop::new(); let window = WindowBuilder::new().with_title("wintry empty").with_inner_size(LogicalSize::new(960.0, 680.0)).build(&events).expect("a window");
    let mut context = wry::WebContext::new(Some(data.into()));
    let view = wry::WebViewBuilder::new_with_web_context(&mut context).with_html("<body style='background:#061a3a;color:#fff;font:700 120px Segoe UI'>empty empty empty empty empty empty").build(&window).expect("a web view");
    let end = std::time::Instant::now() + std::time::Duration::from_secs(20);
    events.run(move |e, _, flow| { let _ = (&view, &window); *flow = ControlFlow::WaitUntil(end); if std::time::Instant::now() >= end || matches!(e, Event::WindowEvent { event: WindowEvent::CloseRequested, .. }) { *flow = ControlFlow::Exit; } })
}
