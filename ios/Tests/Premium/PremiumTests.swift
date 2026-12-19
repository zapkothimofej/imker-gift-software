import StoreKit
import StoreKitTest
import XCTest

final class PremiumTests: XCTestCase {
  func testGermanSubscriptions() async throws {
    let session = try SKTestSession(configurationFileNamed: "Premium")
    session.disableDialogs = true
    defer { session.clearTransactions() }
    let prices = ["premium_monthly": "2,99€", "premium_annual": "19,99€"]
    let products = try await Product.products(for: Array(prices.keys))
    XCTAssertEqual(products.count, 2)
    for product in products {
      session.clearTransactions()
      XCTAssertEqual(product.priceFormatStyle.currencyCode, "EUR")
      XCTAssertEqual(product.displayPrice.filter { !$0.isWhitespace }, prices[product.id])
      let tx = try await session.buyProduct(identifier: product.id)
      XCTAssertEqual(tx.productID, product.id)
      let expected = product.id == "premium_monthly" ? 299 : 1999
      XCTAssertEqual(try XCTUnwrap(tx.price) * 100, Decimal(expected))
      print("DE StoreKit", product.id, product.displayPrice, "transaction", tx.price as Any)
      await tx.finish()
      try session.disableAutoRenewForTransaction(identifier: UInt(tx.id))
      let active = await Transaction.currentEntitlement(for: product.id)
      XCTAssertNotNil(active)
      try session.refundTransaction(identifier: UInt(tx.id))
      for _ in 0..<30 {
        if await Transaction.currentEntitlement(for: product.id) == nil { break }
        try await Task.sleep(for: .milliseconds(100))
      }
      let refunded = await Transaction.currentEntitlement(for: product.id)
      XCTAssertTrue(refunded == nil)
    }
  }
}
