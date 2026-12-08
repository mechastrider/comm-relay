//go:build wails && linux

#include <gtk/gtk.h>
#include "placement.h"

// Access GTK and the normal frame exclusively on the main context.
static GtkWindow *window;
static DesktopFrame normal;

static void remember_normal(void) {
    GdkWindow *surface = gtk_widget_get_window(GTK_WIDGET(window));
    if (!surface) return;
    GdkWindowState state = gdk_window_get_state(surface);
    if (state & (GDK_WINDOW_STATE_MAXIMIZED | GDK_WINDOW_STATE_ICONIFIED | GDK_WINDOW_STATE_FULLSCREEN)) return;
    gtk_window_get_position(window, &normal.x, &normal.y);
    gtk_window_get_size(window, &normal.width, &normal.height);
}

static gboolean configured(GtkWidget *widget, GdkEventConfigure *event, gpointer data) {
    remember_normal();
    return FALSE;
}

static void restore(DesktopFrame f, const char *title) {
    GList *windows = gtk_window_list_toplevels();
    for (GList *item = windows; item; item = item->next) {
        if (g_strcmp0(gtk_window_get_title(item->data), title) == 0) {
            window = GTK_WINDOW(item->data);
            break;
        }
    }
    g_list_free(windows);
    if (!window) return;
    remember_normal();
    g_signal_connect_after(window, "configure-event", G_CALLBACK(configured), NULL);
    if (f.width <= 0) return;

    GdkDisplay *display = gtk_widget_get_display(GTK_WIDGET(window));
    GdkMonitor *monitor = gdk_display_get_monitor_at_point(display, f.x + f.width / 2, f.y);
    if (!monitor) return;
    GdkRectangle area;
    gdk_monitor_get_workarea(monitor, &area);
    f.width = MIN(f.width, area.width);
    f.height = MIN(f.height, area.height);
    f.x = CLAMP(f.x, area.x, area.x + area.width - f.width);
    f.y = CLAMP(f.y, area.y, area.y + area.height - f.height);
    normal = f;
    gtk_window_resize(window, f.width, f.height);
    gtk_window_move(window, f.x, f.y);
    if (f.maximized) gtk_window_maximize(window);
}

typedef struct {
    DesktopFrame frame;
    const char *title;
    gboolean capture, done;
    GMutex mutex;
    GCond cond;
} FrameRequest;

static gboolean perform(gpointer data) {
    FrameRequest *r = data;
    g_mutex_lock(&r->mutex);
    if (!r->capture) {
        restore(r->frame, r->title);
    } else if (window) {
        remember_normal();
        r->frame = normal;
        r->frame.maximized = gtk_window_is_maximized(window);
    }
    r->done = TRUE;
    g_cond_signal(&r->cond);
    g_mutex_unlock(&r->mutex);
    return G_SOURCE_REMOVE;
}

static int run(FrameRequest *r) {
    g_mutex_init(&r->mutex);
    g_cond_init(&r->cond);
    g_main_context_invoke(NULL, perform, r);
    g_mutex_lock(&r->mutex);
    while (!r->done) g_cond_wait(&r->cond, &r->mutex);
    g_mutex_unlock(&r->mutex);
    g_mutex_clear(&r->mutex);
    g_cond_clear(&r->cond);
    return window != NULL;
}

int restoreDesktopFrame(DesktopFrame frame, const char *title) {
    FrameRequest request = {.frame = frame, .title = title};
    return run(&request);
}

int captureDesktopFrame(DesktopFrame *frame) {
    FrameRequest request = {.capture = TRUE};
    int ok = run(&request);
    *frame = request.frame;
    return ok;
}
