## Process entry

Both main packages dispatch pack before flag parsing, Wails single-instance handling and service startup. Offline transfers and the running application coordinate access with an OS lock. The Windows GUI executable preserves redirected streams and attaches to its parent console for interactive output. On macOS invoke the executable under Contents/MacOS. Linux CLI startup does not create a WebView.
