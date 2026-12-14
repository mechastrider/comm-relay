//go:build wails && darwin

#import <Cocoa/Cocoa.h>
#include "placement.h"

static NSWindow *window;
static NSRect normalFrame;

static void onMain(dispatch_block_t block) {
    if ([NSThread isMainThread]) block();
    else dispatch_sync(dispatch_get_main_queue(), block);
}

static void rememberNormal(void) {
    if (!window.isMiniaturized && !window.isZoomed && !(window.styleMask & NSWindowStyleMaskFullScreen))
        normalFrame = window.frame;
}

int restoreDesktopFrame(DesktopFrame f, const char *title) {
    onMain(^{
        NSString *expectedTitle = [NSString stringWithUTF8String:title];
        for (NSWindow *candidate in NSApp.windows) {
            if ([candidate.title isEqualToString:expectedTitle]) {
                window = candidate;
                break;
            }
        }
        if (!window) return;
        normalFrame = window.frame;
        if (f.width > 0) {
            NSRect frame = NSMakeRect(f.x, f.y, f.width, f.height);
            NSScreen *screen = window.screen ?: NSScreen.mainScreen;
            NSPoint title = NSMakePoint(NSMidX(frame), NSMaxY(frame) - 1);
            for (NSScreen *candidate in NSScreen.screens) {
                if (NSPointInRect(title, candidate.frame)) {
                    screen = candidate;
                    break;
                }
            }
            NSRect area = screen.visibleFrame;
            frame.size.width = MIN(f.width, NSWidth(area));
            frame.size.height = MIN(f.height, NSHeight(area));
            frame.origin.x = MAX(NSMinX(area), MIN(f.x, NSMaxX(area) - NSWidth(frame)));
            frame.origin.y = MAX(NSMinY(area), MIN(f.y, NSMaxY(area) - NSHeight(frame)));
            [window setFrame:frame display:YES];
            normalFrame = window.frame;
            if (f.maximized && !window.isZoomed) [window zoom:nil];
        }
        for (NSString *name in @[NSWindowDidMoveNotification, NSWindowDidResizeNotification]) {
            [NSNotificationCenter.defaultCenter addObserverForName:name object:window queue:nil
                usingBlock:^(NSNotification *note) { rememberNormal(); }];
        }
    });
    return window != nil;
}

int captureDesktopFrame(DesktopFrame *f) {
    onMain(^{
        if (!window) return;
        rememberNormal();
        *f = (DesktopFrame){normalFrame.origin.x, normalFrame.origin.y, normalFrame.size.width,
                            normalFrame.size.height, window.isZoomed};
    });
    return window != nil;
}
