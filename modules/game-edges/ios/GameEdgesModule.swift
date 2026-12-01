import ExpoModulesCore
import UIKit

/**
 Holds back iOS's edge swipes while a game is in front: the first swipe in
 from an edge shows a small grabber and stays in the game, and only a second
 one opens Notification Centre, Control Centre or goes home.

 iOS asks the window's root view controller (or the one presented over it)
 which edges to defer. Those come from expo-screen-orientation and React
 Native, and none of them can be told, so every view controller's answer is
 swapped for one that says "all edges" while a game asks for it.
 */
public class GameEdgesModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GameEdges")

    OnCreate {
      GameEdges.install()
    }

    Function("setDeferred") { (deferred: Bool) in
      DispatchQueue.main.async {
        GameEdges.setDeferred(deferred)
      }
    }
  }
}

enum GameEdges {
  /** Read on the main thread only. */
  static var deferred = false
  private static var installed = false

  static func install() {
    guard !installed else {
      return
    }
    installed = true
    let type: AnyClass = UIViewController.self
    guard
      let original = class_getInstanceMethod(type, #selector(getter: UIViewController.preferredScreenEdgesDeferringSystemGestures)),
      let replacement = class_getInstanceMethod(type, #selector(getter: UIViewController.gameEdges_preferredScreenEdgesDeferringSystemGestures))
    else {
      return
    }
    method_exchangeImplementations(original, replacement)
  }

  static func setDeferred(_ value: Bool) {
    guard value != deferred else {
      return
    }
    deferred = value
    // Ask again: each window's root and everything presented over it.
    for scene in UIApplication.shared.connectedScenes {
      guard let windowScene = scene as? UIWindowScene else {
        continue
      }
      for window in windowScene.windows {
        var controller = window.rootViewController
        while let current = controller {
          current.setNeedsUpdateOfScreenEdgesDeferringSystemGestures()
          controller = current.presentedViewController
        }
      }
    }
  }
}

extension UIViewController {
  /** Swapped with `preferredScreenEdgesDeferringSystemGestures`, so calling it here calls the original. */
  @objc var gameEdges_preferredScreenEdgesDeferringSystemGestures: UIRectEdge {
    return GameEdges.deferred ? .all : self.gameEdges_preferredScreenEdgesDeferringSystemGestures
  }
}
