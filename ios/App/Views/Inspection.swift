import AVFoundation
import SwiftUI

struct Inspection: View {
  let hive: Hive
  @Environment(Store.self) private var store
  @Environment(\.words) private var t
  @Environment(Navigation.self) private var nav
  @Environment(\.verticalSizeClass) private var verticalSize
  @State private var expanded = false
  @State private var discard = false
  @State private var error: String?

  var body: some View {
    NavigationStack {
      VStack(spacing: 0) {
        if verticalSize != .compact { ContextHeader(hive: hive) }
        Composer(hive: hive, note: nil) {
          if verticalSize == .compact { ContextHeader(hive: hive).padding(.horizontal, -22) }
          if let last = store.journal.latestEntry(for: hive) {
            lastPlan(last)
          } else if store.journal.notes.isEmpty {
            Button {
              nav.drawer = .demo
            } label: {
              HStack(spacing: 12) {
                Symbol("play", 18).frame(width: 40, height: 40)
                  .background(honey, in: .circle).foregroundStyle(darkInk)
                Text(t("So geht eine Durchsicht", "Как сделать запись")).font(
                  .allo(17, 600))
                Spacer()
                Symbol("down", 16).rotationEffect(.degrees(-90)).foregroundStyle(muted)
              }.padding(.leading, 10).padding(.trailing, 16).frame(minHeight: 56).background(
                cream, in: .rect(cornerRadius: 16))
            }.disabled(nav.busy)
          }
          if store.unreadableDrafts.contains(hive.id) {
            Text(
              t(
                "Der Entwurf ist nicht lesbar. Deine gespeicherten Einträge sind davon nicht betroffen.",
                "Не удалось прочитать черновик. Сохранённые записи не затронуты."))
            Button(t("Entwurf verwerfen", "Удалить черновик"), role: .destructive) {
              discard = true
            }
          }
        }
      }
      .background(paper).toolbar(.hidden, for: .navigationBar)
      .confirmationDialog(
        t("Entwurf verwerfen?", "Удалить черновик?"), isPresented: $discard,
        titleVisibility: .visible
      ) {
        Button(t("Verwerfen", "Удалить"), role: .destructive) {
          do { try store.discardDraft(hive.id) } catch { self.error = t.problem(error) }
        }
        Button(t.cancel, role: .cancel) {}
      }.errorAlert($error, t)
    }
  }

  private func lastPlan(_ note: Note) -> some View {
    Button {
      expanded.toggle()
    } label: {
      HStack {
        VStack(alignment: .leading, spacing: 0) {
          Text(
            (note.plan.isEmpty
              ? t("Letzter Besuch", "Последний осмотр")
              : t("Beim letzten Mal geplant", "План с прошлого осмотра")) + " · "
              + t.date(note.date)
          )
          .journalText(15, 600).foregroundStyle(ochre).frame(minHeight: 22)
          Text(note.plan.isEmpty ? note.work : DictationSplit.visitReminder(note.plan, anchor: note.date, ru: t.ru)).journalText(17).lineLimit(
            expanded ? nil : 1
          ).frame(minHeight: 25)
          if expanded && !note.plan.isEmpty && !note.work.isEmpty {
            Text(note.work).foregroundStyle(.secondary)
          }
        }.frame(maxWidth: .infinity, alignment: .leading)
        Symbol("down", 18).rotationEffect(.degrees(expanded ? 180 : 0)).foregroundStyle(muted)
      }.multilineTextAlignment(.leading).padding(.horizontal, 2).padding(.vertical, 4).contentShape(
        Rectangle())
    }.accessibilityValue(expanded ? t("Geöffnet", "Развёрнуто") : t("Geschlossen", "Свёрнуто"))
  }
}

struct EditEntry: View {
  let hive: Hive
  let note: Note
  @Environment(\.words) private var t

  var body: some View {
    NavigationStack {
      Composer(hive: hive, note: note) {
        Text(t("Eintrag bearbeiten", "Изменить запись")).journalTitle().offset(y: -1)
        Text(
          note.date,
          format: .dateTime.day(.twoDigits).month(.twoDigits).year().hour(
            .twoDigits(amPM: .omitted)
          ).minute(.twoDigits).locale(t.locale)
        )
        .font(.allo(15, tabular: true)).tracking(JournalType.bodySpacing).foregroundStyle(muted)
        .frame(minHeight: 21.75).offset(y: -2)
      }
      .toolbar(.hidden, for: .navigationBar).background(paper).font(.allo(16)).foregroundStyle(ink)
    }
  }
}

private struct Composer<Intro: View>: View {
  let intro: Intro
  let hive: Hive
  let note: Note?
  @Environment(\.words) private var t
  @Environment(\.scenePhase) private var phase
  @Environment(Store.self) private var store
  @Environment(Navigation.self) private var nav
  @AppStorage("speech.ru") private var speech = false
  @AppStorage("dictation.elevenlabs") private var accepted = false
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var showPlan = false
  @State private var previousTranscript: String?
  @State private var introHeight: CGFloat = 55
  @State private var dictation = Dictation()
  @State private var processing = false
  @State private var confirm: EntryField?
  @State private var discard = false
  @State private var edit: Draft
  @State private var error: String?
  @State private var draftError = false
  @State private var draftFlushTask: Task<Void, Never>?
  @FocusState private var focus: EntryField?

  init(hive: Hive, note: Note?, @ViewBuilder intro: () -> Intro) {
    self.intro = intro()
    self.hive = hive
    self.note = note
    _edit = State(initialValue: Draft(done: note?.work ?? "", next: note?.plan ?? ""))
  }

  private var draft: Draft { if note != nil { edit } else { store.drafts[hive.id] ?? edit } }
  private var busy: Bool { processing || dictation.busy }
  private var changed: Bool { draft.done != (note?.work ?? "") || draft.next != (note?.plan ?? "") }
  private var canSave: Bool { !busy && !draft.empty && (note == nil || changed) }
  private var secondField: Bool { note != nil || showPlan || !draft.next.isEmpty }
  private var saveTitle: String {
    note == nil
      ? t("Eintrag speichern", "Сохранить запись")
      : t("Änderungen speichern", "Сохранить изменения")
  }

  var body: some View {
    VStack(spacing: 0) {
      ScrollViewReader { reader in
        GeometryReader { geo in
          ScrollView {
            VStack(alignment: .leading, spacing: 0) {
              VStack(alignment: .leading, spacing: note == nil ? 10 : 4) {
                if note != nil {
                  HStack {
                    Button(t.cancel) {
                      if changed {
                        focus = nil
                        nav.drawer = .discardEdit
                      } else {
                        nav.editing = nil
                      }
                    }
                    .disabled(
                      busy
                    ).foregroundStyle(muted)
                    Spacer()
                    Text(t("Volk ", "Улей ") + store.journal.display(hive)).tracking(
                      JournalType.bodySpacing
                    ).lineLimit(1)
                  }.font(.allo(15, 600)).foregroundStyle(muted).frame(minHeight: 44).padding(
                    .bottom, 2)
                }
                intro
              }
              .onGeometryChange(for: CGFloat.self) {
                $0.size.height
              } action: {
                introHeight = $0
              }
              if !store.unreadableDrafts.contains(hive.id) || note != nil {
                VStack(alignment: .leading, spacing: 12) {
                  fields(height: geo.size.height - 16 - introHeight - (introHeight > 0 ? 12 : 0))
                }.padding(.top, note != nil ? 15 : introHeight > 0 ? 12 : 0)
                if note != nil && focus == nil {
                  saveBar.padding(.horizontal, -22).padding(.top, 4).padding(.bottom, 22)
                }
              }
            }.padding(.horizontal, 22).padding(.top, note == nil ? 16 : 10)
          }
        }
        .scrollDismissesKeyboard(.interactively)
        .onChange(of: nav.settings) { if nav.settings { focus = nil } }
        .onChange(of: nav.entryFocusRequest) {
          if note == nil && !busy { focus = .done }
        }
        .onChange(of: focus) {
          nav.typing = focus != nil
          if let focus { reader.scrollTo(focus, anchor: .top) }
        }
        .onReceive(
          NotificationCenter.default.publisher(for: UIResponder.keyboardDidShowNotification)
        ) { _ in
          if let focus { reader.scrollTo(focus, anchor: .top) }
        }
      }
      if note == nil ? !store.unreadableDrafts.contains(hive.id) : focus != nil {
        saveBar.padding(.bottom, note == nil ? 0 : 16)
      }
    }
    .interactiveDismissDisabled(busy || (note != nil && changed))

    .onChange(of: busy) { nav.busy = busy }
    .onChange(of: phase) {
      if phase != .active { flushPendingDraft() }
      if phase == .background {
        if dictation.phase == .recording {
          dictation.stop()
        } else if dictation.phase == .waiting {
          dictation.cancel()
        }
      }
    }
    .onReceive(NotificationCenter.default.publisher(for: AVAudioSession.interruptionNotification)) {
      _ in dictation.stop()
    }
    .onDisappear {
      flushPendingDraft()
      focus = nil
      if dictation.busy { dictation.cancel() }
      nav.busy = false
      nav.typing = false
    }
    .alert(
      t("Durchsicht diktieren?", "Диктовать осмотр?"),
      isPresented: Binding(get: { confirm != nil }, set: { if !$0 { confirm = nil } }),
      presenting: confirm
    ) { field in
      Button(t.cancel, role: .cancel) {}
      Button(t("Diktieren", "Диктовать")) {
        accepted = true
        start(field)
      }
    } message: { _ in
      Text(
        t(
          "Beim Diktieren geht deine Stimme zur Texterkennung an ElevenLabs. Nur der Text wird ins Journal übernommen. Die Aufnahme endet nach spätestens drei Minuten.",
          "Голос передаётся в ElevenLabs для распознавания. В дневник попадает только текст. Запись длится не более трёх минут."
        ))
    }
    .confirmationDialog(
      note == nil
        ? t("Entwurf verwerfen?", "Удалить черновик?")
        : t("Änderungen verwerfen?", "Отменить изменения?"), isPresented: $discard,
      titleVisibility: .visible
    ) {
      Button(t("Verwerfen", "Удалить"), role: .destructive) {
        if note != nil {
          nav.editing = nil
        } else {
          draftFlushTask?.cancel()
          draftFlushTask = nil
          do {
            try store.discardDraft(hive.id)
            edit = Draft()
            showPlan = false
            draftError = false
            focus = nil
          } catch { self.error = t.problem(error) }
        }
      }
      Button(t.cancel, role: .cancel) {}
    }
    .errorAlert($error, t)
  }

  @ViewBuilder private func fields(height: CGFloat) -> some View {
    field(.done, height: height)
    if note != nil { field(.next, height: 0) }
    if let message = dictation.message { Text(message).journalText(15).foregroundStyle(rust) }
    if draftError {
      Text(
        t(
          "Der Entwurf konnte nicht gesichert werden. Speichere den Eintrag, bevor du die App schließt.",
          "Не удалось записать черновик. Сохраните запись перед выходом.")
      ).foregroundStyle(rust).journalText(15)
    }
  }

  private var saveBar: some View {
    Button(saveTitle, action: save).buttonStyle(HoneyButton()).disabled(!canSave)
      .keyboardShortcut(.return, modifiers: .command)
      .padding(.horizontal, 22).padding(.top, 12).padding(.bottom, focus == nil ? 0 : 6).background(
        paper)
  }

  private func field(_ key: EntryField, height: CGFloat) -> some View {
    let first = key == .done
    let label = first ? t.done : t.next
    let draftID = draft.id
    let text = first ? draft.done : draft.next
    let active = dictation.field == key
    let lined = first && note == nil
    let extra: CGFloat =
      (draft.photoCount > 0 && !active ? 76 : 0) + (text.hasRussian ? 56 : 0)
      + (secondField ? 136 : 0)
    return VStack(alignment: .leading, spacing: lined ? 12 : 6) {
      HStack(alignment: .center) {
        if lined {
          Text(Date.now, format: .dateTime.weekday(.wide).day().month(.wide).locale(t.locale))
            .font(.allo(20, 650)).tracking(-0.6)
          Spacer(minLength: 2)
          Menu {
            Button(t.next) {
              withAnimation(splitAnimation) { showPlan = true }
              focus = .next
            }
            if !draft.empty {
              Button(t("Entwurf verwerfen", "Удалить черновик"), role: .destructive) {
                discard = true
              }
            }
          } label: {
            Image("bee").resizable().frame(width: 29, height: 29)
          }
          .accessibilityLabel(t("Eintragsoptionen", "Параметры записи")).disabled(busy)
        } else {
          fieldLabel(first)
        }
      }
      if lined && secondField { fieldLabel(true).transition(reveal(y: -5, delay: 0.09)) }
      TextField(
        label,
        text: Binding(
          get: {
            active && !dictation.preview.isEmpty
              ? [text, dictation.preview].filter { !$0.isEmpty }.joined(separator: " ") : text
          },
          set: { value in
            // UIKit may flush a final editing event after a save or a hive switch.
            guard draftID == draft.id, !busy,
              note != nil || (nav.tab == .inspection && nav.selected == hive.id)
            else { return }
            write(value, to: key)
          }),
        prompt: Text(
          first
            ? t("Was hast du heute gemacht?", "Что вы сделали сегодня?")
            : t("Zum Beispiel „Futter prüfen“", "Например, проверить корм")
        ).foregroundStyle(muted), axis: .vertical
      )
      .accessibilityLabel(label)
      .id(key)
      .lineLimit(1...14)
      .font(.allo(18)).lineSpacing(lined ? 10 : 4)
      .overlay(alignment: .topLeading) {
        if lined, let previousTranscript {
          Text(previousTranscript).font(.allo(18)).lineSpacing(10).lineLimit(14)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .background(surface).allowsHitTesting(false).accessibilityHidden(true)
            .transition(.asymmetric(insertion: .identity, removal: .opacity))
            .task {
              await Task.yield()
              guard !Task.isCancelled else { return }
              withAnimation(.timingCurve(0.42, 0, 0.58, 1, duration: 0.165)) {
                self.previousTranscript = nil
              }
            }
        }
      }
      .padding(.top, lined ? 5 : 1)
      .frame(
        maxWidth: .infinity, minHeight: lined ? max(64, height - 143 - extra) : 77,
        alignment: .topLeading
      )
      .background { if lined { NotebookRules() } }
      .contentShape(Rectangle()).onTapGesture { if !busy { focus = key } }
      .focused($focus, equals: key).disabled(busy)
      if lined && secondField { planBox.transition(reveal(y: 12, delay: 0.07)) }
      if first && !active {
        if let note, note.photoCount != nil { Photos(id: note.id) }
        if note == nil && draft.photoCount > 0 {
          Photos(id: draft.id, draftHive: hive.id).id(draft.id).disabled(busy).padding(.bottom, 12)
        }
      }
      if text.hasRussian {
        Translation(texts: [text], willTranslate: { focus = nil }).disabled(busy)
      }
      HStack(spacing: 6) {
        if active {
          RecordingStatus(dictation: dictation)
        } else if first && note == nil {
          PhotoTools(hive: hive.id, processing: $processing).disabled(busy)
        }
        Spacer(minLength: 0)
        microphone(key)
      }
      .id(lined && secondField)
      .transition(lined && secondField ? reveal(y: 3, delay: 0) : .identity)
    }
    .padding(.leading, 17).padding(.trailing, lined ? 17 : 13)
    .padding(.top, lined ? 17 : 16).padding(.bottom, lined ? 17 : 13).background(
      first ? Color.clear : honey.opacity(0.12), in: .rect(cornerRadius: 20)
    ).card()
    .overlay {
      if focus == key || active {
        RoundedRectangle(cornerRadius: 20).strokeBorder(accent, lineWidth: 2).allowsHitTesting(
          false)
      }
    }
    .contextMenu {
      if note == nil && !busy {
        Button(t.next) {
          withAnimation(splitAnimation) { showPlan = true }
          focus = .next
        }
        if !draft.empty {
          Button(t("Entwurf verwerfen", "Удалить черновик"), role: .destructive) { discard = true }
        }
      }
    }
  }

  private func fieldLabel(_ first: Bool) -> some View {
    HStack(spacing: 9) {
      Symbol(first ? "check" : "next", 18).foregroundStyle(first ? leaf : accent).frame(
        width: 28, height: 28
      )
      .background(first ? leaf.opacity(0.15) : cream, in: .circle)
      Text(first ? t.done : t.next).journalText(17, 650).foregroundStyle(
        first && note != nil ? ink : first ? leaf : accent)
    }.foregroundStyle(first ? leaf : accent)
  }

  private var planBox: some View {
    let sourceID = draft.id
    let active = dictation.field == .next
    return VStack(alignment: .leading, spacing: 4) {
      HStack {
        fieldLabel(false)
        Spacer()
        microphone(.next, compact: true)
      }
      TextField(
        t.next,
        text: Binding(
          get: {
            if active && !dictation.preview.isEmpty {
              return [draft.next, dictation.preview].filter { !$0.isEmpty }.joined(separator: " ")
            }
            return draft.next
          },
          set: { value in
            if !busy && sourceID == draft.id && nav.tab == .inspection && nav.selected == hive.id {
              write(value, to: .next)
            }
          }),
        prompt: Text(t("Zum Beispiel „Futter prüfen“", "Например, проверить корм")).foregroundStyle(
          muted), axis: .vertical
      )
      .id(EntryField.next).font(.allo(18)).lineSpacing(4).lineLimit(1...5)
      .focused($focus, equals: .next).disabled(busy)
      if active { RecordingStatus(dictation: dictation) }
      if draft.next.hasRussian {
        Translation(texts: [draft.next], willTranslate: { focus = nil }).disabled(busy)
      }
    }
    .padding(.horizontal, 13).padding(.bottom, 11).padding(.top, 3)
    .background(honey.opacity(0.12), in: .rect(cornerRadius: 14))
  }

  private func microphone(_ key: EntryField, compact: Bool = false) -> some View {
    let active = dictation.field == key
    let recording = active && dictation.phase == .recording
    let startTitle =
      key == .done
      ? t("Arbeit per Sprache erfassen", "Записать выполненную работу голосом")
      : t("Plan per Sprache erfassen", "Записать план голосом")
    return Button {
      if recording {
        dictation.stop()
      } else if active {
        dictation.cancel()
      } else if accepted {
        start(key)
      } else {
        focus = nil
        confirm = key
      }
    } label: {
      Group {
        if recording {
          RoundedRectangle(cornerRadius: 5).frame(width: 18, height: 18)
        } else {
          Symbol(active ? "close" : "mic", compact ? 21 : 26)
        }
      }
      .frame(width: compact ? 44 : 56, height: compact ? 44 : 56)
      .foregroundStyle(active ? Color.white : compact ? accent : darkInk)
      .background(active ? rust : compact ? Color.clear : honey, in: .circle).contentShape(
        Rectangle())
    }.accessibilityLabel(
      recording ? t("Aufnahme beenden", "Завершить запись") : active ? t.cancel : startTitle
    )
    .disabled(busy && !active)
  }

  private func reveal(y: CGFloat, delay: Double) -> AnyTransition {
    if reduceMotion { return .identity }
    return .opacity.combined(with: .offset(y: y))
      .animation(.timingCurve(0.22, 0.61, 0.36, 1, duration: 0.21).delay(delay))
  }

  private var splitAnimation: Animation? {
    reduceMotion ? nil : .timingCurve(0.42, 0, 0.2, 1, duration: 0.29)
  }

  private func start(_ key: EntryField) {
    focus = nil
    dictation.start(field: key, ru: speech, words: t) { text in
      var updated = draft
      updated.appendTranscript(text, selected: key)
      if key == .done, note == nil, !secondField, !updated.next.isEmpty, !reduceMotion {
        let old = [draft.done, dictation.preview].filter { !$0.isEmpty }.joined(separator: " ")
        if !old.isEmpty { previousTranscript = old }
      }
      withAnimation(splitAnimation) {
        if !updated.next.isEmpty { showPlan = true }
        apply(updated, immediate: true)
      }
    }
  }

  private func write(_ value: String, to key: EntryField) {
    var copy = draft
    guard value != (key == .done ? copy.done : copy.next) else { return }
    copy.original = nil
    if key == .done { copy.done = value } else { copy.next = value }
    dictation.message = nil
    apply(copy, immediate: false)
  }

  private func apply(_ copy: Draft, immediate: Bool) {
    if note != nil {
      edit = copy
    } else if immediate {
      draftFlushTask?.cancel()
      draftFlushTask = nil
      do {
        try store.setDraft(copy, hive: hive.id)
        draftError = false
      } catch { draftError = true }
    } else {
      do {
        try store.stageDraft(copy, hive: hive.id)
        // Keep a failed-save warning visible until the delayed flush actually succeeds.
        let hiveID = hive.id
        draftFlushTask?.cancel()
        draftFlushTask = Task {
          do { try await Task.sleep(for: .milliseconds(300)) } catch { return }
          guard !Task.isCancelled else { return }
          do {
            try store.flushDraft(hiveID)
            draftError = false
          } catch { draftError = true }
        }
      } catch { draftError = true }
    }
  }

  private func flushPendingDraft() {
    guard note == nil, draftFlushTask != nil else { return }
    draftFlushTask?.cancel()
    draftFlushTask = nil
    do {
      try store.flushDraft(hive.id)
      draftError = false
    } catch { draftError = true }
  }

  private func save() {
    guard canSave else { return }
    draftFlushTask?.cancel()
    draftFlushTask = nil
    do {
      focus = nil
      if let note {
        try store.revise(note, kind: "edit", done: draft.done.trimmed, next: draft.next.trimmed)
        nav.savedID = note.id
        nav.editing = nil
      } else {
        let id = try store.saveEntry(hive: hive.id, ru: t.ru)
        edit = Draft()
        showPlan = false
        draftError = false
        dictation.message = nil
        nav.show(.history, hive: hive.id, saved: id)
      }
    } catch { self.error = t.problem(error) }
  }
}

private struct RecordingStatus: View {
  let dictation: Dictation
  @Environment(\.words) private var t
  var body: some View {
    VStack(alignment: .leading, spacing: 3) {
      if dictation.phase == .recording {
        HStack {
          VoiceWave(levels: dictation.levels)
          Text(String(format: "%02d:%02d", dictation.seconds / 60, dictation.seconds % 60))
            .font(.allo(15, tabular: true))
        }
        switch dictation.connection {
        case .live: Text(t("Live-Mitschrift", "Текст в реальном времени"))
        case .batch: Text(t("Text folgt nach dem Stopp", "Текст появится после остановки"))
        case .connecting: Text(t("Verbindung wird aufgebaut …", "Подключение …"))
        }
      } else {
        RecognitionSpinner()
        Text(
          dictation.phase == .waiting
            ? t("Mikrofon wird vorbereitet …", "Подготовка микрофона …")
            : t("Sprache wird erkannt …", "Распознаю речь …"))
      }
    }.journalText(15).foregroundStyle(muted)
  }
}

private struct NotebookRules: View {
  var body: some View {
    Canvas { context, size in
      var path = Path()
      for y in stride(from: CGFloat(31), to: size.height, by: 32) {
        path.addRect(CGRect(x: 0, y: y, width: size.width, height: 1))
      }
      context.fill(path, with: .color(ink.opacity(0.13)))
    }.allowsHitTesting(false)
  }
}

private struct RecognitionSpinner: View {
  @Environment(\.accessibilityReduceMotion) private var reduce
  @State private var spinning = false
  var body: some View {
    Circle().stroke(line, lineWidth: 2)
      .overlay {
        Circle().trim(from: 0, to: 0.25).stroke(accent, lineWidth: 2)
          .rotationEffect(.degrees(spinning ? 225 : -135))
          .animation(
            spinning ? .linear(duration: 0.85).repeatForever(autoreverses: false) : nil,
            value: spinning)
      }
      .frame(width: 18, height: 18).padding(1).accessibilityHidden(true)
      .onChange(of: reduce, initial: true) { spinning = !reduce }
  }
}
