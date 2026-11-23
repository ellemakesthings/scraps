import AVFoundation
import SwiftUI

/// Flatlay Notebook on iPad: the notebook engine full screen in a web view, with native help for the Pencil,
/// sticker cut-outs, backups and a disk mirror of everything in it.
@main
struct FlatlayApp: App {
    init() {
        // paper sounds mix with whatever you're listening to, and never take over the audio
        try? AVAudioSession.sharedInstance().setCategory(.ambient, options: [.mixWithOthers])
    }

    var body: some Scene {
        WindowGroup {
            NotebookView()
                .ignoresSafeArea()
                .background(Color(NotebookView.Coordinator.deskColor))
                .statusBarHidden(true)
                .persistentSystemOverlays(.hidden)   // the home indicator fades away
                .defersSystemGestures(on: .bottom)    // a page pulled near the bottom edge isn't mistaken for "go home"
        }
    }
}
