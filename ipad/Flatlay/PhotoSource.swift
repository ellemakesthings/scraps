import PhotosUI
import UIKit
import UniformTypeIdentifiers

/// Where a photo to cut stickers from comes from: Photos, the camera, the clipboard or Files.
/// The cutting itself happens in the notebook (lasso.js): you draw a loop and the sticker takes its shape.
@MainActor
final class PhotoSource: NSObject, PHPickerViewControllerDelegate, UIImagePickerControllerDelegate, UINavigationControllerDelegate, UIDocumentPickerDelegate {
    typealias Done = (String?) -> Void   // a data URL, or nil if cancelled
    private static var running: PhotoSource?   // keeps the flow alive while a picker is up

    private weak var host: UIViewController?
    private let done: Done
    private var finished = false

    private init(host: UIViewController, done: @escaping Done) { self.host = host; self.done = done }

    /// Show the source menu anchored at `anchor` (in `sourceView`); with a zero rect it pops from the screen's centre.
    static func pick(host: UIViewController, sourceView: UIView, anchor: CGRect, done: @escaping Done) {
        guard running == nil else { return done(nil) }
        let flow = PhotoSource(host: host, done: done)
        running = flow
        flow.menu(sourceView: sourceView, anchor: anchor)
    }

    private func finish(_ image: UIImage?) {
        guard !finished else { return }
        finished = true
        Self.running = nil
        guard let image else { return done(nil) }
        // off the main thread: a 12 MP photo takes a moment to resize and encode
        Task.detached(priority: .userInitiated) {
            let url = image.normalized(maxSide: 2400).photoDataURL()
            await MainActor.run { self.done(url) }
        }
    }

    private func menu(sourceView: UIView, anchor: CGRect) {
        guard let host else { return finish(nil) }
        let sheet = UIAlertController(title: "Cut stickers from…", message: nil, preferredStyle: .actionSheet)
        sheet.addAction(UIAlertAction(title: "Photos", style: .default) { _ in self.pickPhoto() })
        if UIImagePickerController.isSourceTypeAvailable(.camera) {
            sheet.addAction(UIAlertAction(title: "Camera", style: .default) { _ in self.takePhoto() })
        }
        if UIPasteboard.general.hasImages {
            sheet.addAction(UIAlertAction(title: "Paste", style: .default) { _ in self.finish(UIPasteboard.general.image) })
        }
        sheet.addAction(UIAlertAction(title: "Files", style: .default) { _ in self.pickFile() })
        sheet.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in self.finish(nil) })
        if let pop = sheet.popoverPresentationController {
            pop.sourceView = sourceView
            pop.sourceRect = anchor == .zero ? CGRect(x: sourceView.bounds.midX, y: sourceView.bounds.midY, width: 1, height: 1) : anchor
            pop.permittedArrowDirections = anchor == .zero ? [] : [.left, .right, .up, .down]
        }
        host.present(sheet, animated: true)
    }

    private func pickPhoto() {
        var config = PHPickerConfiguration()
        config.filter = .images
        config.selectionLimit = 1
        config.preferredAssetRepresentationMode = .current
        let picker = PHPickerViewController(configuration: config)
        picker.delegate = self
        host?.present(picker, animated: true)
    }

    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        guard let provider = results.first?.itemProvider, provider.canLoadObject(ofClass: UIImage.self) else { return finish(nil) }
        provider.loadObject(ofClass: UIImage.self) { obj, _ in
            let img = obj as? UIImage
            DispatchQueue.main.async { self.finish(img) }
        }
    }

    private func takePhoto() {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = self
        host?.present(picker, animated: true)
    }

    func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
        picker.dismiss(animated: true)
        finish(info[.originalImage] as? UIImage)
    }
    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { picker.dismiss(animated: true); finish(nil) }

    private func pickFile() {
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.image], asCopy: true)
        picker.delegate = self
        host?.present(picker, animated: true)
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        finish(urls.first.flatMap { UIImage(contentsOfFile: $0.path) })
    }
    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { finish(nil) }
}

extension UIImage {
    /// Upright and no bigger than `maxSide`.
    nonisolated func normalized(maxSide: CGFloat) -> UIImage {
        let k = min(1, maxSide / max(size.width, size.height))
        if k == 1 && imageOrientation == .up { return self }
        let target = CGSize(width: (size.width * k).rounded(), height: (size.height * k).rounded())
        let f = UIGraphicsImageRendererFormat(); f.scale = 1
        return UIGraphicsImageRenderer(size: target, format: f).image { _ in draw(in: CGRect(origin: .zero, size: target)) }
    }

    /// JPEG for photos; PNG when the image has transparency (a cut-out someone copied), so the lasso keeps it.
    nonisolated func photoDataURL() -> String? {
        let alpha: Bool = {
            guard let a = cgImage?.alphaInfo else { return false }
            return ![.none, .noneSkipFirst, .noneSkipLast].contains(a)
        }()
        if alpha, let png = pngData() { return "data:image/png;base64," + png.base64EncodedString() }
        return jpegData(compressionQuality: 0.9).map { "data:image/jpeg;base64," + $0.base64EncodedString() }
    }
}
