import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

enum PhotoCodec {
  /// Generate fresh JPEGs from pixels, not the original container with GPS and camera metadata.
  static func jpeg(_ data: Data) throws -> Data {
    guard let source = CGImageSourceCreateWithData(data as CFData, nil),
      let type = CGImageSourceGetType(source) as String?,
      let ut = UTType(type), ut.conforms(to: .image), !ut.conforms(to: .svg)
    else { throw JournalError.invalidPhoto }
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: 1440,
      kCGImageSourceShouldCacheImmediately: true,
    ]
    guard let input = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else {
      throw JournalError.invalidPhoto
    }
    let image: CGImage
    switch input.alphaInfo {
    case .none, .noneSkipLast, .noneSkipFirst:
      image = input
    default:
      guard
        let ctx = CGContext(
          data: nil, width: input.width, height: input.height, bitsPerComponent: 8,
          bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
          bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
      else { throw JournalError.invalidPhoto }
      let bounds = CGRect(x: 0, y: 0, width: input.width, height: input.height)
      ctx.setFillColor(red: 1, green: 1, blue: 1, alpha: 1)
      ctx.fill(bounds)
      ctx.draw(input, in: bounds)
      guard let flattened = ctx.makeImage() else { throw JournalError.invalidPhoto }
      image = flattened
    }
    return try encodeJPEG(image)
  }

  static func encodeJPEG(_ image: CGImage) throws -> Data {
    for quality in [0.8, 0.65, 0.5] {
      let bytes = NSMutableData()
      guard
        let destination = CGImageDestinationCreateWithData(
          bytes, UTType.jpeg.identifier as CFString, 1, nil)
      else {
        throw JournalError.invalidPhoto
      }
      CGImageDestinationAddImage(
        destination, image, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
      if CGImageDestinationFinalize(destination), bytes.length <= 1_500_000 { return bytes as Data }
    }
    throw JournalError.invalidPhoto
  }

  @concurrent static func prepare(_ data: Data) async throws -> Data {
    try Task.checkCancellation()
    return try jpeg(data)
  }
}
