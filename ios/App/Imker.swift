import ClerkKit
import ClerkKitUI
import SwiftUI

@main struct Imker: App {
  init() { Clerk.configure(publishableKey: "pk_live_Y2xlcmsuaW1rZXIudGhpbW9mZWouZGUk") }
  var body: some Scene { WindowGroup { Root().environment(Clerk.shared) } }
}
