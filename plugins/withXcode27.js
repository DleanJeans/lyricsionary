const { withAppDelegate, withInfoPlist, withPodfile } = require('@expo/config-plugins');

/**
 * Lets the app build with Xcode 27 and open afterwards. Expo does both by itself from SDK 58: remove this after that upgrade.
 *
 * - Xcode 27 builds nothing for an iOS older than 15, which some libraries still ask for.
 * - iOS closes an app built with it that doesn't use UIKit scenes. The app still starts in AppDelegate as Expo wrote it;
 *   the scene only takes over its window, and passes on what iOS then tells the scene instead of AppDelegate: coming to
 *   the front, leaving, and links (Spotify's sign-in).
 */
const SCENE_DELEGATE = `
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  private var appDelegate: AppDelegate? {
    UIApplication.shared.delegate as? AppDelegate
  }

  func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
    guard let windowScene = scene as? UIWindowScene, let appWindow = appDelegate?.window else { return }
    appWindow.windowScene = windowScene
    appWindow.frame = windowScene.coordinateSpace.bounds
    window = appWindow
    appWindow.makeKeyAndVisible()
    open(connectionOptions.urlContexts)
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    open(URLContexts)
  }

  private func open(_ contexts: Set<UIOpenURLContext>) {
    for context in contexts {
      var options: [UIApplication.OpenURLOptionsKey: Any] = [.openInPlace: context.options.openInPlace]
      if let source = context.options.sourceApplication { options[.sourceApplication] = source }
      _ = appDelegate?.application(UIApplication.shared, open: context.url, options: options)
    }
  }

  func sceneDidBecomeActive(_ scene: UIScene) {
    appDelegate?.applicationDidBecomeActive(UIApplication.shared)
  }

  func sceneWillResignActive(_ scene: UIScene) {
    appDelegate?.applicationWillResignActive(UIApplication.shared)
  }

  func sceneWillEnterForeground(_ scene: UIScene) {
    appDelegate?.applicationWillEnterForeground(UIApplication.shared)
  }

  func sceneDidEnterBackground(_ scene: UIScene) {
    appDelegate?.applicationDidEnterBackground(UIApplication.shared)
  }
}
`;

const SCENE_MANIFEST = {
  UIApplicationSupportsMultipleScenes: false,
  UISceneConfigurations: {
    UIWindowSceneSessionRoleApplication: [
      { UISceneConfigurationName: 'Default Configuration', UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).SceneDelegate' },
    ],
  },
};

const POST_INSTALL = 'post_install do |installer|';
const POD_TARGETS = `
    # Xcode 27 builds for iOS 15 and later only (plugins/withXcode27.js)
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |build|
        oldest = build.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        build.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '15.1' if oldest && Gem::Version.new(oldest) < Gem::Version.new('15.1')
      end
    end`;

module.exports = function withXcode27(config) {
  config = withPodfile(config, (config) => {
    const { contents } = config.modResults;
    if (!contents.includes(POST_INSTALL)) throw new Error('withXcode27: the Podfile has no post_install');
    if (!contents.includes('plugins/withXcode27.js')) config.modResults.contents = contents.replace(POST_INSTALL, POST_INSTALL + POD_TARGETS);
    return config;
  });
  config = withInfoPlist(config, (config) => {
    config.modResults.UIApplicationSceneManifest = SCENE_MANIFEST;
    return config;
  });
  return withAppDelegate(config, (config) => {
    const { language, contents } = config.modResults;
    // A template that differs from the one this was written for fails here, not when the app opens
    if (language !== 'swift' || !contents.includes('class AppDelegate: ExpoAppDelegate') || !contents.includes('var window: UIWindow?')) {
      throw new Error("withXcode27: AppDelegate isn't the Expo SDK 55 one");
    }
    if (!contents.includes('class SceneDelegate')) config.modResults.contents = contents + SCENE_DELEGATE;
    return config;
  });
};
