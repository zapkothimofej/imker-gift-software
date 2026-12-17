import AVFoundation
import ImageIO
import PhotosUI
import SwiftUI

struct PhotoTools: View {
  let hive: String
  @Binding var processing: Bool
  @Environment(Store.self) private var store
  @Environment(\.words) private var t
  @State private var picked: [PhotosPickerItem] = []
  @State private var camera = false
  @State private var error: String?
  private var count: Int { store.drafts[hive]?.photoCount ?? 0 }

  var body: some View {
    HStack(spacing: 2) {
      if processing {
        ProgressView().frame(width: 44, height: 44)
      } else if count < 3 {
        Button {
          Task { await openCamera() }
        } label: {
          Symbol("camera", 21).frame(width: 36, height: 36).background(paper, in: .circle).frame(
            width: 44, height: 44
          ).contentShape(Rectangle())
        }.accessibilityLabel(t("Foto aufnehmen", "Сделать фото"))
        PhotosPicker(
          selection: $picked, maxSelectionCount: 3 - count, selectionBehavior: .ordered,
          matching: .images, preferredItemEncoding: .current
        ) {
          Symbol("image", 21).frame(width: 36, height: 36).background(paper, in: .circle).frame(
            width: 44, height: 44
          ).contentShape(Rectangle())
        }.accessibilityLabel(t("Foto wählen", "Выбрать фото"))
      }
    }
    .onChange(of: picked) {
      guard !picked.isEmpty else { return }
      let items = picked
      picked = []
      processing = true
      Task {
        defer { processing = false }
        do {
          var photos = try currentPhotos()
          for item in items {
            guard let data = try await item.loadTransferable(type: Data.self) else {
              throw JournalError.invalidPhoto
            }
            photos.append(try await PhotoCodec.prepare(data))
          }
          try store.setPhotos(photos, hive: hive)
        } catch { self.error = t.problem(error) }
      }
    }
    .fullScreenCover(isPresented: $camera) {
      Camera { image in
        camera = false
        guard let image else {
          processing = false
          return
        }
        Task {
          defer { processing = false }
          do {
            guard let data = image.jpegData(compressionQuality: 0.94) else {
              throw JournalError.invalidPhoto
            }
            let jpeg = try await PhotoCodec.prepare(data)
            try store.setPhotos(currentPhotos() + [jpeg], hive: hive)
          } catch { self.error = t.problem(error) }
        }
      }.ignoresSafeArea()
    }
    .errorAlert($error, t)
  }

  private func currentPhotos() throws -> [Data] {
    guard let draft = store.drafts[hive], draft.photoCount > 0 else { return [] }
    return try store.files.readAlbum(draft.id)
  }

  private func openCamera() async {
    guard !processing else { return }
    processing = true
    guard UIImagePickerController.isSourceTypeAvailable(.camera),
      await AVCaptureDevice.requestAccess(for: .video)
    else {
      processing = false
      error = t(
        "Kamera nicht verfügbar. Erlaube den Zugriff in den Einstellungen oder wähle ein Bild aus.",
        "Камера недоступна. Разрешите доступ в настройках или выберите снимок.")
      return
    }
    camera = true
  }
}

private struct Camera: UIViewControllerRepresentable {
  let finish: (UIImage?) -> Void
  func makeCoordinator() -> Coordinator { Coordinator(finish: finish) }
  func makeUIViewController(context: Context) -> UIImagePickerController {
    let view = UIImagePickerController()
    view.sourceType = .camera
    view.delegate = context.coordinator
    return view
  }
  func updateUIViewController(_ controller: UIImagePickerController, context: Context) {}
  final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate
  {
    let finish: (UIImage?) -> Void
    init(finish: @escaping (UIImage?) -> Void) { self.finish = finish }
    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { finish(nil) }
    func imagePickerController(
      _ picker: UIImagePickerController,
      didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
    ) {
      finish(info[.originalImage] as? UIImage)
    }
  }
}

struct Photos: View {
  let id: String
  var draftHive: String? = nil
  var journal = false
  @Environment(\.verticalSizeClass) private var vertical
  @Environment(\.displayScale) private var scale
  @State private var thumbnails: [CGImage?] = []
  private var height: CGFloat { journal ? 60 : vertical == .compact ? 44 : 52 }
  private var width: CGFloat { journal ? 76 : height }
  private var pixelSize: Int { Int((width * scale * 1.5).rounded(.up)) }
  @Environment(Store.self) private var store
  @Environment(\.words) private var t
  @State private var images: [Data]?
  @State private var selected: Int?
  @State private var error: String?
  @State private var index = 0

  var body: some View {
    Group {
      if let images {
        if images.isEmpty {
          Label(
            t("Foto noch nicht verfügbar", "Фото пока недоступно"),
            systemImage: "photo.badge.exclamationmark"
          )
          .font(.footnote).foregroundStyle(.secondary)
        } else {
          HStack(spacing: journal || vertical == .compact ? 8 : 12) {
            ForEach(images.indices, id: \.self) { i in
              if thumbnails.indices.contains(i), let image = thumbnails[i] {
                ZStack(alignment: .topTrailing) {
                  Button {
                    index = i
                    selected = i
                  } label: {
                    Image(decorative: image, scale: scale).resizable().scaledToFill().frame(
                      width: width, height: height
                    )
                    .clipShape(.rect(cornerRadius: 12)).contentShape(Rectangle())
                  }.accessibilityLabel(t("Foto öffnen ", "Открыть фото ") + "\(i+1)")
                  if let draftHive {
                    Button {
                      var next = images
                      next.remove(at: i)
                      do { try store.setPhotos(next, hive: draftHive) } catch {
                        self.error = t.problem(error)
                      }
                    } label: {
                      Symbol("close", 15).frame(width: 22, height: 22)
                        .background(surface, in: .circle).overlay { Circle().strokeBorder(line) }
                        .shadow(color: darkInk.opacity(0.2), radius: 2.5, y: 1)
                        .frame(width: 34, height: 34).contentShape(Circle())
                    }.offset(x: 11, y: -11).accessibilityLabel(
                      t("Foto entfernen ", "Убрать фото ") + "\(i+1)")
                  }
                }
              }
            }
          }.buttonStyle(.plain)
        }
      } else {
        ProgressView().frame(height: height)
      }
    }
    .task(id: id + "-\(store.albumRevision)-\(pixelSize)") {
      let files = store.files
      let key = id
      let pixels = pixelSize
      let (bytes, previews) = await Task.detached(priority: .userInitiated) {
        let data = (try? files.readAlbum(key)) ?? []
        let options: [CFString: Any] = [
          kCGImageSourceCreateThumbnailFromImageAlways: true,
          kCGImageSourceCreateThumbnailWithTransform: true,
          kCGImageSourceShouldCacheImmediately: true,
          kCGImageSourceThumbnailMaxPixelSize: pixels,
        ]
        let small = data.map { photo -> CGImage? in
          guard let source = CGImageSourceCreateWithData(photo as CFData, nil) else { return nil }
          return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
        }
        return (data, small)
      }.value
      guard !Task.isCancelled else { return }
      thumbnails = previews
      images = bytes
    }
    .errorAlert($error, t)
    .fullScreenCover(
      isPresented: Binding(get: { selected != nil }, set: { if !$0 { selected = nil } })
    ) {
      ZStack(alignment: .topTrailing) {
        Color.black.ignoresSafeArea()
        TabView(selection: $index) {
          ForEach((images ?? []).indices, id: \.self) { i in
            if let bytes = images?[i], let image = UIImage(data: bytes) {
              ZoomablePhoto(image: image).tag(i)
            }
          }
        }.tabViewStyle(.page(indexDisplayMode: .automatic))
        Button {
          selected = nil
        } label: {
          Image(systemName: "xmark").font(.headline).frame(width: 46, height: 46)
            .foregroundStyle(.white).background(.ultraThinMaterial, in: .circle)
        }.padding().accessibilityLabel(t.close)
      }.preferredColorScheme(.dark)
    }
  }
}

private struct ZoomablePhoto: UIViewRepresentable {
  let image: UIImage
  func makeCoordinator() -> Coordinator { Coordinator() }
  func makeUIView(context: Context) -> UIScrollView {
    let scroll = UIScrollView()
    scroll.delegate = context.coordinator
    scroll.maximumZoomScale = 5
    scroll.showsVerticalScrollIndicator = false
    scroll.showsHorizontalScrollIndicator = false
    let photo = context.coordinator.photo
    photo.contentMode = .scaleAspectFit
    photo.image = image
    photo.frame = scroll.bounds
    photo.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    scroll.addSubview(photo)
    return scroll
  }
  func updateUIView(_ uiView: UIScrollView, context: Context) {}
  final class Coordinator: NSObject, UIScrollViewDelegate {
    let photo = UIImageView()
    func viewForZooming(in scrollView: UIScrollView) -> UIView? { photo }
  }
}
