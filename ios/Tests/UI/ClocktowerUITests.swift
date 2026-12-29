#if targetEnvironment(simulator)
import XCTest

final class ClocktowerUITests: XCTestCase {
    @MainActor func testTowerScopeAndReturn() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        func screenshot(_ label: String) {
            let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            shot.name = label
            shot.lifetime = .keepAlways
            add(shot)
        }
        func button(_ label: String) -> XCUIElement {
            app.buttons.matching(NSPredicate(format:"label == %@", label)).firstMatch
        }
        func tap(_ label: String, _ timeout: TimeInterval = 10) {
            let b = button(label)
            XCTAssertTrue(b.waitForExistence(timeout: timeout), "missing " + label)
            b.tap()
        }
        func text(_ value: String) -> XCUIElement {
            app.staticTexts.matching(NSPredicate(format:"label CONTAINS %@",value)).firstMatch
        }
        XCTAssertTrue(button("方塔试枪").waitForExistence(timeout:18))
        XCTAssertTrue(text("iOS 1.2.2").waitForExistence(timeout:5))
        screenshot("lobby")
        tap("开关音效")
        tap("武器库")
        tap("手枪")
        screenshot("arsenal")
        // WKWebView exposes aria-pressed buttons as switches in XCTest.
        let head = app.switches["爆头 ×1.85"]
        XCTAssertTrue(head.waitForExistence(timeout: 6))
        head.tap()
        let damage = app.staticTexts.matching(NSPredicate(format:"label == %@", "30")).firstMatch
        XCTAssertTrue(damage.waitForExistence(timeout:5))
        screenshot("headshot")
        app.switches["身体"].tap()
        XCTAssertTrue(app.staticTexts["16"].waitForExistence(timeout:5))
        tap("关闭")
        tap("方塔试枪")
        tap("瞄准",40)
        XCTAssertTrue(button("4×").waitForExistence(timeout:8))
        XCTAssertTrue(text("42 m").waitForExistence(timeout:6))
        screenshot("8x")
        tap("射击")
        XCTAssertTrue(text("05").waitForExistence(timeout:5))
        tap("4×")
        XCTAssertTrue(button("8×").waitForExistence(timeout:5))
        screenshot("4x")
        tap("瞄准")
        XCTAssertTrue(text("58").waitForExistence(timeout:5))
        screenshot("hit")
        let view = app.coordinate(withNormalizedOffset: CGVector(dx:0.61,dy:0.36))
        let tilt = view.withOffset(CGVector(dx:0,dy:46))
        view.press(forDuration:0.08,thenDragTo:tilt,withVelocity:.slow,thenHoldForDuration:0.3)
        screenshot("sill")
        tap("下楼")
        XCTAssertTrue(text("下楼中").waitForExistence(timeout:5))
        screenshot("stairs")
        tap("对局菜单")
        tap("离开对局")
        XCTAssertTrue(button("方塔试枪").waitForExistence(timeout:8))
        tap("选择模式")
        let explore = app.buttons.matching(NSPredicate(format:"label CONTAINS %@", "自由探索")).firstMatch
        XCTAssertTrue(explore.waitForExistence(timeout:5))
        explore.tap()
        tap("确认选择")
        tap("离线探索")
        XCTAssertTrue(button("瞄准").waitForExistence(timeout:24))
        screenshot("grass")
        let stick = app.coordinate(withNormalizedOffset: CGVector(dx:0.15,dy:0.66))
        let forward = stick.withOffset(CGVector(dx:-46,dy:23))
        stick.press(forDuration:0.12,thenDragTo:forward,withVelocity:.slow,thenHoldForDuration:1.35)
        screenshot("walking")
        tap("对局菜单")
        tap("离开对局")
        tap("选择模式")
        let mode = app.buttons.matching(NSPredicate(format:"label CONTAINS %@", "空降生存")).firstMatch
        XCTAssertTrue(mode.waitForExistence(timeout:5))
        mode.tap()
        tap("确认选择")
        tap("离线作战")
        XCTAssertTrue(button("跳伞").waitForExistence(timeout:22))
        screenshot("survival")
        tap("对局菜单")
        tap("离开对局")
        XCTAssertTrue(button("方塔试枪").waitForExistence(timeout:8))
    }
}
#endif
