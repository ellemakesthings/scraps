import XCTest

/// Drives the real app (Simulator or the iPad itself) the way a finger would. It works in its own notebook, "test drive",
/// made from home and deleted from the library at the end, so your notebooks are left as they were.
/// Steps: home → new notebook (keyboard) → open → write (keyboard) → draw → two-finger undo → turn → cut out from a pasted
/// photo (lasso) → +2 pages → export a spread (share sheet) → library → delete. Screenshots of each step are attached.
final class SmokeTests: XCTestCase {
    let app = XCUIApplication()
    var win: XCUIElement { app.windows.firstMatch }
    var page: XCUIElement { app.webViews.firstMatch }

    override func setUp() {
        continueAfterFailure = true
        XCUIDevice.shared.orientation = .landscapeLeft
        app.launch()
        XCTAssertTrue(page.waitForExistence(timeout: 15))
        sleep(4)   // the page fades in once every texture has arrived
    }

    private func at(_ x: CGFloat, _ y: CGFloat) -> XCUICoordinate { win.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y)) }
    private func shot(_ name: String) {
        let a = XCTAttachment(screenshot: app.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a)
    }
    /// a button (or text) in the notebook by its words, ignoring case (the buttons are styled in capitals)
    private func web(_ label: String, prefix: Bool = false) -> XCUIElement {
        let p = NSPredicate(format: prefix ? "label BEGINSWITH[c] %@" : "label ==[c] %@", label)
        let b = page.buttons.matching(p).firstMatch
        return b.exists ? b : page.staticTexts.matching(p).firstMatch
    }
    private func hideKeyboard() {
        let hide = app.keyboards.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'hide' OR label CONTAINS[c] 'dismiss'")).firstMatch
        if hide.exists { hide.tap() } else { at(0.5, 0.02).tap() }
        sleep(1)
    }
    private func dismissPopover() { at(0.03, 0.04).tap(); sleep(1) }
    /// typing goes somewhere: the on-screen keyboard is up, or (with a hardware keyboard attached) something has keyboard focus
    private func canType(timeout: TimeInterval = 4) -> Bool { app.keyboards.firstMatch.waitForExistence(timeout: timeout) }
    /// type by tapping the on-screen keys (XCUITest's typeText can't reach a contenteditable inside a web view)
    private func tapKeys(_ text: String) {
        for ch in text {
            let k = ch == " " ? app.keyboards.keys["space"] : app.keyboards.keys[String(ch)]
            if k.exists { k.tap() }
        }
    }

    func testNotebookFlow() throws {
        shot("01-home")

        // a notebook of its own, named on the shelf: the keyboard must come up for the name.
        // Home shows when a book is closed; if one was left open, go through the library (its name, top left)
        if !web("new notebook").exists {
            page.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'all notebooks'")).firstMatch.tap(); sleep(1)
        }
        web("new notebook").tap(); sleep(1)
        XCTAssertTrue(canType(), "keyboard for the new notebook's name")
        shot("02-new-notebook")
        app.typeText("test drive\n"); sleep(5)   // it opens on the desk
        XCTAssertTrue(web("test drive").waitForExistence(timeout: 6), "home shows the new notebook")
        shot("03-home-test-drive")

        // open it
        web("open").tap(); sleep(2)
        shot("04-open")

        // the tools are tabs in notebook view (on the desk they're objects): switch for the test, switch back at the end
        let wasDesk = !web("pen").exists
        if wasDesk { web("notebook").tap(); sleep(2) }

        // the pen: tap low on the right page; the keyboard rises and the notebook lifts above it
        web("pen").tap(); sleep(1)
        at(0.72, 0.78).tap(); sleep(1)
        let keyboardUp = canType()
        XCTAssertTrue(keyboardUp, "keyboard for a new text box")
        if keyboardUp { tapKeys("hello ipad"); sleep(1) }
        shot("05-text-keyboard")
        hideKeyboard()
        web("pen").tap(); sleep(1)
        shot("06-text-done")

        // the pencil tool with a finger (the test can't hold an Apple Pencil), then a two-finger tap undoes it
        web("pencil").tap(); sleep(1)
        at(0.2, 0.35).press(forDuration: 0.05, thenDragTo: at(0.42, 0.5)); sleep(1)
        shot("07-drawn")
        win.twoFingerTap(); sleep(1)
        shot("08-two-finger-undo")
        web("pencil").tap(); sleep(1)

        // turn a page with a swipe from the outer edge
        at(0.93, 0.5).press(forDuration: 0.05, thenDragTo: at(0.2, 0.5)); sleep(2)
        shot("09-turned")

        // cut stickers from a pasted photo: the photo opens under the lasso
        if let path = Bundle(for: Self.self).path(forResource: "subject", ofType: "jpg"), let img = UIImage(contentsOfFile: path) {
            UIPasteboard.general.image = img
        }
        web("stickers").tap(); sleep(1)
        let cut = web("cut out from a photo")
        XCTAssertTrue(cut.waitForExistence(timeout: 3), "cut-out button on the sheet")
        cut.tap(); sleep(1)
        shot("10-source-menu")
        let paste = app.buttons["Paste"]
        if paste.waitForExistence(timeout: 3) {
            paste.tap()
            for allow in [app.buttons["Allow Paste"], app.alerts.buttons["Allow Paste"], XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["Allow Paste"]] {
                if allow.waitForExistence(timeout: 2) { allow.tap(); break }
            }
            XCTAssertTrue(web("draw a loop around anything").waitForExistence(timeout: 8), "lasso over the photo")
            sleep(1)
            shot("11-lasso")
            web("done").tap(); sleep(1)
        } else {
            XCTFail("no Paste option in the source menu")
            app.buttons["Cancel"].firstMatch.tap()
        }

        // +2 pages from settings: the book is rebuilt with 22
        web("settings").tap(); sleep(1)
        shot("12-settings")
        web("+2 pages").tap(); sleep(5)
        web("settings").tap(); sleep(1)
        XCTAssertTrue(web("22 in this notebook", prefix: true).exists || page.staticTexts.matching(NSPredicate(format: "label CONTAINS '22'")).count > 0, "22 pages after adding two")
        shot("13-pages-added")

        // export this spread: the share sheet
        let spread = web("this spread")
        if spread.waitForExistence(timeout: 3) {
            spread.tap(); sleep(4)
            shot("14-share-sheet")
            dismissPopover()
        } else { XCTFail("no export buttons in settings") }

        if wasDesk { web("desk").tap(); sleep(2) }

        // the library, then delete "test drive" — and any left from earlier runs (each delete opens the next most recent)
        page.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'all notebooks'")).firstMatch.tap(); sleep(1)
        shot("15-library")
        web("close").tap(); sleep(1)
        for _ in 0..<4 {
            let open = page.buttons.matching(NSPredicate(format: "label BEGINSWITH[c] 'test drive' AND label CONTAINS[c] 'all notebooks'")).firstMatch
            let home = page.staticTexts.matching(NSPredicate(format: "label ==[c] 'test drive'")).firstMatch
            guard open.exists || home.exists else { break }
            if home.exists && !open.exists { web("library", prefix: true).tap(); sleep(1) } else { open.tap(); sleep(1) }
            let more = page.buttons.matching(NSPredicate(format: "label ==[c] 'more' OR label == '···'")).firstMatch
            guard more.waitForExistence(timeout: 3) else { XCTFail("no ⋯ on the shelf"); break }
            more.tap(); sleep(1)
            shot("16-book-menu")
            web("delete notebook").tap(); sleep(1)
            web("delete “test drive”", prefix: true).tap(); sleep(5)
        }
        shot("17-after-delete")
        XCTAssertFalse(page.staticTexts.matching(NSPredicate(format: "label ==[c] 'test drive'")).firstMatch.exists, "test drive is gone")
    }
}
