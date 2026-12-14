// The companion on the iOS home screen.
//
// The app writes a JSON snapshot (src/lib/avatarWidget.ts) into the shared
// App Group whenever the creature changes. This widget never computes growth:
// it only counts whole days since the last workout and picks the matching
// rung of the mood ladder the snapshot carries, so it dims on schedule while
// the app stays closed. The TS twin of that lookup is `widgetViewFor`, and
// `npm run test:avatar` pins it against the app's own mood maths.
//
// Stills are fetched from Supabase storage once, downsampled, and cached in
// the App Group container. Widgets can't play video, so clips are never used.

import ImageIO
import SwiftUI
import UniformTypeIdentifiers
import WidgetKit

private let appGroup = "group.com.ryzr.app"
private let snapshotKey = "ryzr.avatarWidget"
private let snapshotVersion = 1
private let tapURL = URL(string: "ryzr://today")!
/// `DIM_STRENGTH` in src/lib/avatar.ts.
private let dimStrength = 0.25

// MARK: - Snapshot

struct MoodRung: Codable {
  let fromDays: Int
  let mood: String
  let expression: String
  let line: String
  let glow: Double
}

struct AvatarSnapshot: Codable {
  let v: Int
  let character: String
  let characterName: String
  let stage: String
  let stageIndex: Int
  let stageName: String
  let nextStageName: String?
  let progress: Double
  let lastWorkoutDay: String?
  let images: [String: String]
  let ladder: [MoodRung]

  static func load() -> AvatarSnapshot? {
    guard
      let raw = UserDefaults(suiteName: appGroup)?.string(forKey: snapshotKey),
      let data = raw.data(using: .utf8),
      let snap = try? JSONDecoder().decode(AvatarSnapshot.self, from: data),
      snap.v == snapshotVersion,
      !snap.ladder.isEmpty
    else { return nil }
    return snap
  }

  /// Local calendar day, matching `dayKey()` in avatar.ts.
  private static func day(from key: String) -> Date? {
    let parts = key.split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3 else { return nil }
    return Calendar.current.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
  }

  /// The rung in force on `date`. -1 days means "never trained".
  func rung(on date: Date) -> MoodRung {
    var days = -1
    if let key = lastWorkoutDay, let last = Self.day(from: key) {
      let cal = Calendar.current
      let diff = cal.dateComponents([.day], from: cal.startOfDay(for: last), to: cal.startOfDay(for: date)).day ?? 0
      days = max(0, diff)
    }
    var pick = ladder[0]
    for r in ladder where days >= r.fromDays { pick = r }
    return pick
  }
}

// MARK: - Image cache

private enum StillCache {
  static let maxPixel = 360
  static let maxAge: TimeInterval = 7 * 24 * 3600

  static var directory: URL {
    let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup)
      ?? FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    let dir = base.appendingPathComponent("companion-widget", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }

  static func file(for url: URL) -> URL {
    directory.appendingPathComponent(url.lastPathComponent)
  }

  static func cached(_ url: URL) -> UIImage? {
    UIImage(contentsOfFile: file(for: url).path)
  }

  static func isFresh(_ url: URL) -> Bool {
    let attrs = try? FileManager.default.attributesOfItem(atPath: file(for: url).path)
    guard let modified = attrs?[.modificationDate] as? Date else { return false }
    return Date().timeIntervalSince(modified) < maxAge
  }

  /// Downloads, downsamples (widgets have a tight memory budget) and stores
  /// a still. Keeps the old copy if the download fails.
  static func fetch(_ url: URL) async {
    guard let (data, response) = try? await URLSession.shared.data(from: url),
          (response as? HTTPURLResponse)?.statusCode == 200,
          let source = CGImageSourceCreateWithData(data as CFData, nil)
    else { return }
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: maxPixel,
    ]
    guard
      let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary),
      let dest = CGImageDestinationCreateWithURL(file(for: url) as CFURL, UTType.png.identifier as CFString, 1, nil)
    else { return }
    CGImageDestinationAddImage(dest, image, nil)
    CGImageDestinationFinalize(dest)
  }
}

// MARK: - Timeline

struct AvatarEntry: TimelineEntry {
  let date: Date
  let snapshot: AvatarSnapshot?
  let rung: MoodRung?
  let image: UIImage?
}

struct AvatarProvider: TimelineProvider {
  func placeholder(in context: Context) -> AvatarEntry {
    AvatarEntry(date: Date(), snapshot: nil, rung: nil, image: nil)
  }

  func getSnapshot(in context: Context, completion: @escaping (AvatarEntry) -> Void) {
    guard let snap = AvatarSnapshot.load() else {
      completion(placeholder(in: context))
      return
    }
    let rung = snap.rung(on: Date())
    let image = snap.images[rung.expression].flatMap { URL(string: $0) }.flatMap { StillCache.cached($0) }
    completion(AvatarEntry(date: Date(), snapshot: snap, rung: rung, image: image))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<AvatarEntry>) -> Void) {
    guard let snap = AvatarSnapshot.load() else {
      // Nothing yet: the app reloads us as soon as it writes a snapshot.
      completion(Timeline(entries: [placeholder(in: context)], policy: .never))
      return
    }

    Task {
      // Mood only changes at local midnight, so one entry now plus one per
      // upcoming day covers the whole ladder (the last rung starts at 7).
      let cal = Calendar.current
      let now = Date()
      var dates = [now]
      let today = cal.startOfDay(for: now)
      for offset in 1...8 {
        if let d = cal.date(byAdding: .day, value: offset, to: today) { dates.append(d) }
      }
      let rungs = dates.map { snap.rung(on: $0) }

      // Fetch only the expressions this timeline will actually show.
      var images: [String: UIImage] = [:]
      for expression in Set(rungs.map(\.expression)) {
        guard let s = snap.images[expression], let url = URL(string: s) else { continue }
        if !StillCache.isFresh(url) { await StillCache.fetch(url) }
        if let img = StillCache.cached(url) { images[expression] = img }
      }

      let entries = zip(dates, rungs).map { date, rung in
        AvatarEntry(date: date, snapshot: snap, rung: rung, image: images[rung.expression])
      }
      // If a still is missing (offline), try again soon; otherwise the app
      // reloads us whenever the creature changes.
      let missing = rungs.contains { images[$0.expression] == nil }
      let policy: TimelineReloadPolicy = missing
        ? .after(now.addingTimeInterval(30 * 60))
        : .after(dates.last ?? now.addingTimeInterval(24 * 3600))
      completion(Timeline(entries: entries, policy: policy))
    }
  }
}

// MARK: - Views

private struct CreatureView: View {
  let image: UIImage?
  let glow: Double

  var body: some View {
    ZStack {
      if let image {
        Image(uiImage: image).resizable().scaledToFit()
      } else {
        Image("WidgetPreview").resizable().scaledToFit()
      }
      // Same overlay CompanionArt uses: `dimForGlow` in avatar.ts.
      Color("DimOverlay").opacity((1 - min(1, max(0, glow))) * dimStrength)
    }
  }
}

struct AvatarWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: AvatarEntry

  var body: some View {
    Group {
      if let snap = entry.snapshot, let rung = entry.rung {
        if family == .systemMedium {
          medium(snap, rung)
        } else {
          CreatureView(image: entry.image, glow: rung.glow)
            .padding(8)
            .accessibilityLabel("\(snap.stageName). \(rung.line)")
        }
      } else {
        empty
      }
    }
    .containerBackground(for: .widget) { tile }
    .widgetURL(tapURL)
  }

  /// The moonlit companion tile (src/constants/companionTile.json): a cool
  /// spotlight from above, centred on the creature. Stops and centre mirror
  /// the app's; the radius is in points because widgets have fixed sizes.
  private var tile: some View {
    let center = family == .systemMedium ? UnitPoint(x: 0.22, y: 0.34) : UnitPoint(x: 0.5, y: 0.34)
    return RadialGradient(
      gradient: Gradient(stops: [
        .init(color: Color("TileLight"), location: 0),
        .init(color: Color("TileMid"), location: 0.48),
        .init(color: Color("TileEdge"), location: 1),
      ]),
      center: center,
      startRadius: 0,
      endRadius: 135
    )
  }

  private func medium(_ snap: AvatarSnapshot, _ rung: MoodRung) -> some View {
    HStack(spacing: 12) {
      CreatureView(image: entry.image, glow: rung.glow)
        .frame(width: 128, height: 128)
      VStack(alignment: .leading, spacing: 3) {
        Text(snap.characterName.uppercased())
          .font(.system(size: 11, weight: .bold, design: .monospaced))
          .tracking(1.2)
          .foregroundStyle(Color("TextSecondary"))
        Text(snap.stageName)
          .font(.system(size: 20, weight: .black))
          .foregroundStyle(Color("TextPrimary"))
          .lineLimit(1)
          .minimumScaleFactor(0.8)
        Text(rung.line)
          .font(.system(size: 13))
          .foregroundStyle(Color("TextSecondary"))
          .lineLimit(2)
        Spacer(minLength: 4)
        ProgressView(value: min(1, max(0, snap.progress)))
          .tint(Color("Ember"))
          .background(Color("Track"))
        Text(snap.nextStageName.map { "Next: \($0)" } ?? "Fully grown")
          .font(.system(size: 11))
          .foregroundStyle(Color("Muted"))
      }
      .padding(.vertical, 14)
      .padding(.trailing, 14)
    }
    .padding(.leading, 6)
  }

  private var empty: some View {
    VStack(spacing: 6) {
      Image("WidgetPreview").resizable().scaledToFit().opacity(0.6)
      Text("Open RYZR to wake your companion")
        .font(.system(size: 11, weight: .semibold))
        .foregroundStyle(Color("TextSecondary"))
        .multilineTextAlignment(.center)
    }
    .padding(10)
  }
}

struct AvatarWidget: Widget {
  let kind = "RyzrCompanion"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: AvatarProvider()) { entry in
      AvatarWidgetView(entry: entry)
    }
    .configurationDisplayName("RYZR Companion")
    .description("Your companion grows when you train, and gets sleepy when you don't.")
    .supportedFamilies([.systemSmall, .systemMedium])
    .contentMarginsDisabled()
  }
}
