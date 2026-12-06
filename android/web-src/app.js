(function () {
  "use strict";

  var STORAGE_KEY = "memorya_android_state_v2";
  var DATA = window.MEMORYA_OFFLINE_DATA || {
    grammar: [],
    referencePacks: [],
    starterWords: [],
  };

  function safeGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function safeSet(key, val) {
    try {
      window.localStorage.setItem(key, val);
    } catch (e) {
      // Ignore WebView restricted storage errors safely
    }
  }

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function uid() {
    return "loc-" + Math.random().toString(36).slice(2, 10) + "-" + Date.now().toString(36);
  }

  function initialState() {
    var raw = safeGet(STORAGE_KEY);
    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.words)) {
          return parsed;
        }
      } catch (e) {
        // Re-initialize cleanly if corrupt
      }
    }

    var starter = (DATA.starterWords || []).map(function (w, idx) {
      return {
        id: "starter-" + idx,
        word: w.word,
        lemma: w.lemma || w.word,
        ipa: w.ipa || "",
        partOfSpeech: w.part_of_speech || "noun",
        cefrLevel: w.cefr_level || "B1",
        englishDefinition: w.english_definition || "",
        uzbekTranslation: w.uzbek_translation || "",
        russianTranslation: w.russian_translation || "",
        usageNotes: w.usage_notes || "",
        commonMistakes: w.common_mistakes || "",
        exampleEn: (w.examples && w.examples[0] && w.examples[0].english_sentence) || "",
        exampleUz: (w.examples && w.examples[0] && w.examples[0].uzbek_translation) || "",
        exampleRu: (w.examples && w.examples[0] && w.examples[0].russian_translation) || "",
        dictionaryId: "dict-cefr-starter",
        sourceType: "cefr",
        status: "new",
        reps: 0,
        nextDue: 0,
      };
    });

    return {
      lang: "uz",
      tab: "home",
      vocabSubTab: "library",
      studySubTab: "cards",
      activeDictId: "all",
      activePackId: "countable-uncountable",
      activeCefr: "A1",
      activeLessonSlug: null,
      searchQuery: "",
      tableSearchQuery: "",
      streakDays: 1,
      lastStudyDate: todayIso(),
      dictionaries: [
        {
          id: "dict-cefr-starter",
          title: "CEFR Starter Words",
          sourceType: "cefr",
          packId: null,
        },
      ],
      words: starter,
      grammarProgress: {},
      tableProgress: {},
    };
  }

  var state = initialState();
  var cardRevealed = false;
  var tableCardRevealed = false;
  var tableCursor = 0;
  var quizSession = null;
  var lessonQuizAnswers = {};
  var lessonQuizSubmitted = false;

  function saveState() {
    safeSet(STORAGE_KEY, JSON.stringify(state));
  }

  function recordStudyDay() {
    var today = todayIso();
    if (state.lastStudyDate === today) return;
    var yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    if (state.lastStudyDate === yesterday) {
      state.streakDays = (state.streakDays || 1) + 1;
    } else {
      state.streakDays = 1;
    }
    state.lastStudyDate = today;
    saveState();
  }

  var T = {
    uz: {
      navHome: "Bosh sahifa",
      navVocab: "Lug'at",
      navStudy: "Mashq",
      navGrammar: "Grammatika",
      navCloud: "Cloud & AI",
      online: "Onlayn",
      offline: "Oflayn",
      subtitle: "Android Oflayn Rejim",
      fallbackMsg: "Ilova birinchi marta internetsiz ochildi. Hozir o'rnatilgan oflayn rejim ishlayapti; bir marta internetga ulansangiz to'liq MEMORYA interfeysi avtomatik saqlanadi.",
      heroTitle: "Internetsiz ham to'liq ingliz tili mashg'uloti",
      heroDesc: "Oflayn so'z yodlash, 5 ta tayyor jadval (Countable / Uncountable), A1–C2 grammatika va Android ovozli talaffuz.",
      openCloudBtn: "Cloud Workspace'ni ochish (EmirAI)",
      needInternet: "Cloud va EmirAI Live uchun internet talab etiladi.",
      statWords: "So'zlar",
      statMastered: "O'zlashtirildi",
      statGrammar: "Grammatika",
      quickStudy: "Kartochkalarni takrorlash",
      quickGrammar: "A1–C2 Grammatika",
      quickTables: "So'z jadvallari",
      libTab: "Mening lug'atim",
      tablesTab: "Jadvallar",
      addWordBtn: "+ So'z qo'shish",
      newDictPlaceholder: "Yangi manba lug'at nomi...",
      createDictBtn: "Yaratish",
      allDicts: "Barchasi",
      searchWords: "So'z yoki tarjima qidirish...",
      searchTables: "Jadvaldan qidirish...",
      importTableBtn: "Jadvalni lug'atimga qo'shish",
      removeTableBtn: "Jadval lug'atini o'chirish",
      cardsTab: "Kartochkalar",
      quizTab: "Test",
      showAnswer: "Tarjima va misolni ko'rish",
      again: "Qiyin",
      good: "Yaxshi",
      easy: "Oson",
      noDueTitle: "Barcha so'zlar takrorlandi!",
      noDueDesc: "Yangi so'z qo'shing, Jadvaldan yuklang yoki Test rejimida bilimingizni tekshiring.",
      resetDeckBtn: "Barcha kartochkalarni qayta mashq qilish",
      startQuizBtn: "8 savollik testni boshlash",
      grammarPlanTitle: "A1–C2 Grammatika darslari",
      backToGrammar: "← Barcha darajalarga qaytish",
      formulaLbl: "Formula",
      rulesLbl: "Qoida va tushuntirish",
      examplesLbl: "Ovozli misollar",
      mistakesLbl: "Ko'p uchraydigan xatolar",
      quizTitle: "Mavzuni mustahkamlash testi",
      checkQuizBtn: "Natijani tekshirish",
      retakeQuizBtn: "Qayta yechish",
      cloudTitle: "Cloud Sinxronizatsiya va EmirAI Live",
      cloudDesc: "Onlayn bo'lganingizda to'liq web-platformaga (Supabase Cloud, 10–100 EmirAI so'z yaratish va GoPrep EmirAI Live instruktor) bir tugma bilan o'ting.",
      ttsTestTitle: "Android Oflayn Ovoz (TTS) tekshiruvi",
      backupTitle: "Oflayn zaxira nusxa (JSON Backup)",
      exportBackup: "Nusxani ko'chirish",
      importBackup: "JSON dan tiklash",
      deleteDictPrompt: "Manba lug'atni o'chirish",
      deleteKeepWords: "Faqat guruhni o'chirish (so'zlar qoladi)",
      deleteWithWords: "Lug'at va barcha so'zlarni o'chirish",
      cancel: "Bekor qilish",
    },
    en: {
      navHome: "Home",
      navVocab: "Vocabulary",
      navStudy: "Practice",
      navGrammar: "Grammar",
      navCloud: "Cloud & AI",
      online: "Online",
      offline: "Offline",
      subtitle: "Android Offline Bootstrap",
      fallbackMsg: "Opened without cache on first offline launch. Connect online once so the full MEMORYA app caches automatically for offline use.",
      heroTitle: "Full English mastery — even with zero internet",
      heroDesc: "Offline flashcards, 5 curated reference tables (Countable/Uncountable), complete A1–C2 grammar & Android native TTS.",
      openCloudBtn: "Open Cloud Workspace (EmirAI)",
      needInternet: "Internet connection required for Cloud Sync & EmirAI Live.",
      statWords: "Words",
      statMastered: "Mastered",
      statGrammar: "Grammar",
      quickStudy: "Practice Flashcards",
      quickGrammar: "A1–C2 Grammar",
      quickTables: "Reference Tables",
      libTab: "My Vocabulary",
      tablesTab: "Tables",
      addWordBtn: "+ Add Word",
      newDictPlaceholder: "New dictionary name...",
      createDictBtn: "Create",
      allDicts: "All",
      searchWords: "Search words or meanings...",
      searchTables: "Search inside table...",
      importTableBtn: "Add table to vocabulary",
      removeTableBtn: "Delete table dictionary",
      cardsTab: "Flashcards",
      quizTab: "Quiz",
      showAnswer: "Reveal Meaning & Example",
      again: "Again",
      good: "Good",
      easy: "Easy",
      noDueTitle: "All caught up!",
      noDueDesc: "Add custom words, import a reference table, or run an offline quiz.",
      resetDeckBtn: "Review all cards again",
      startQuizBtn: "Start 8-Question Quiz",
      grammarPlanTitle: "CEFR A1–C2 Grammar Curriculum",
      backToGrammar: "← Back to all levels",
      formulaLbl: "Formula",
      rulesLbl: "Grammar Explanation",
      examplesLbl: "Audio Examples",
      mistakesLbl: "Common Mistakes",
      quizTitle: "Topic Mastery Quiz",
      checkQuizBtn: "Check Answers",
      retakeQuizBtn: "Retake Quiz",
      cloudTitle: "Cloud Workspace & EmirAI Live",
      cloudDesc: "Switch seamlessly to the online workspace for Supabase Cloud Sync, EmirAI batch packs (1–100), and EmirAI Live speaking coaching.",
      ttsTestTitle: "Android Native Offline Voice Test",
      backupTitle: "Offline JSON Backup",
      exportBackup: "Copy JSON Backup",
      importBackup: "Restore from JSON",
      deleteDictPrompt: "Delete Source Dictionary",
      deleteKeepWords: "Remove dictionary only (keep words)",
      deleteWithWords: "Delete dictionary & all its words",
      cancel: "Cancel",
    },
    ru: {
      navHome: "Главная",
      navVocab: "Словарь",
      navStudy: "Тренинг",
      navGrammar: "Грамматика",
      navCloud: "Cloud и AI",
      online: "Онлайн",
      offline: "Офлайн",
      subtitle: "Android Офлайн-режим",
      fallbackMsg: "Первый запуск без сети. Подключите интернет один раз, чтобы полный интерфейс MEMORYA автоматически сохранился для офлайна.",
      heroTitle: "Полноценная учёба без интернета",
      heroDesc: "Флеш-карточки, 5 таблиц (исчисляемые/неисчисляемые), вся грамматика A1–C2 и встроенная озвучка Android.",
      openCloudBtn: "Открыть облако (EmirAI)",
      needInternet: "Для Cloud Sync и EmirAI Live нужен интернет.",
      statWords: "Слов",
      statMastered: "Освоено",
      statGrammar: "Грамматика",
      quickStudy: "Учить карточки",
      quickGrammar: "Грамматика A1–C2",
      quickTables: "Таблицы слов",
      libTab: "Мой словарь",
      tablesTab: "Таблицы",
      addWordBtn: "+ Добавить",
      newDictPlaceholder: "Название нового словаря...",
      createDictBtn: "Создать",
      allDicts: "Все",
      searchWords: "Поиск по слову или переводу...",
      searchTables: "Поиск в таблице...",
      importTableBtn: "Добавить таблицу в словарь",
      removeTableBtn: "Удалить словарь таблицы",
      cardsTab: "Карточки",
      quizTab: "Тест",
      showAnswer: "Показать перевод и пример",
      again: "Сложно",
      good: "Хорошо",
      easy: "Легко",
      noDueTitle: "Всё повторено!",
      noDueDesc: "Добавьте свои слова, загрузите таблицу или пройдите офлайн-тест.",
      resetDeckBtn: "Повторить все карточки снова",
      startQuizBtn: "Начать тест (8 вопросов)",
      grammarPlanTitle: "Программа грамматики A1–C2",
      backToGrammar: "← Ко всем уровням",
      formulaLbl: "Формула",
      rulesLbl: "Объяснение правила",
      examplesLbl: "Озвученные примеры",
      mistakesLbl: "Частые ошибки",
      quizTitle: "Тест для закрепления",
      checkQuizBtn: "Проверить ответы",
      retakeQuizBtn: "Пройти заново",
      cloudTitle: "Облако и EmirAI Live",
      cloudDesc: "Перейдите в облачную версию для синхронизации Supabase, генерации наборов EmirAI и живого тренера EmirAI Live.",
      ttsTestTitle: "Проверка офлайн-озвучки Android",
      backupTitle: "Локальная копия (JSON)",
      exportBackup: "Скопировать JSON",
      importBackup: "Восстановить из JSON",
      deleteDictPrompt: "Удалить источник-словарь",
      deleteKeepWords: "Удалить только группу (слова останутся)",
      deleteWithWords: "Удалить словарь и все его слова",
      cancel: "Отмена",
    },
  };

  function dict() {
    return T[state.lang] || T.uz;
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function toast(msg) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      el.classList.add("hidden");
    }, 2600);
  }

  function haptic() {
    try {
      if (window.MemoryaAndroid && window.MemoryaAndroid.vibrateTap) {
        window.MemoryaAndroid.vibrateTap();
      }
    } catch (e) {}
  }

  function speakText(text, accent, rate) {
    var clean = String(text || "").trim();
    if (!clean) return;
    var acc = accent || "us";
    var spd = rate === "slow" ? 0.76 : 0.96;

    try {
      if (window.MemoryaAndroid && window.MemoryaAndroid.speak) {
        window.MemoryaAndroid.speak(clean, acc, spd);
        haptic();
        return;
      }
    } catch (e) {}

    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(clean);
        u.lang = acc === "gb" ? "en-GB" : "en-US";
        u.rate = spd;
        window.speechSynthesis.speak(u);
      } catch (e) {
        toast("Speech engine unavailable.");
      }
    } else {
      toast("Speech engine unavailable on this browser.");
    }
  }

  function isDeviceOnline() {
    try {
      if (window.MemoryaAndroid && typeof window.MemoryaAndroid.isOnline === "function") {
        return Boolean(window.MemoryaAndroid.isOnline());
      }
    } catch (e) {}
    return typeof navigator !== "undefined" ? navigator.onLine !== false : false;
  }

  function updateChrome() {
    var d = dict();
    var online = isDeviceOnline();
    document.getElementById("langBtn").textContent = state.lang.toUpperCase();
    document.getElementById("headerSubtitle").textContent = d.subtitle;
    var netBadge = document.getElementById("netBadge");
    var netLabel = document.getElementById("netLabel");
    netLabel.textContent = online ? d.online : d.offline;
    if (online) {
      netBadge.classList.remove("offline");
    } else {
      netBadge.classList.add("offline");
    }

    var labels = document.querySelectorAll("[data-i18n]");
    for (var i = 0; i < labels.length; i++) {
      var k = labels[i].getAttribute("data-i18n");
      if (d[k]) labels[i].textContent = d[k];
    }

    var navItems = document.querySelectorAll(".nav-item");
    for (var j = 0; j < navItems.length; j++) {
      var tab = navItems[j].getAttribute("data-tab");
      if (tab === state.tab) navItems[j].classList.add("active");
      else navItems[j].classList.remove("active");
    }

    var bannerEl = document.getElementById("bannerContainer");
    if (window.location.search.indexOf("fallback=1") >= 0 && !bannerEl.dataset.dismissed) {
      bannerEl.innerHTML =
        '<div style="padding:10px 14px 0"><div class="card card-warn" style="padding:12px 14px;font-size:12px;display:flex;flex-direction:column;gap:8px;"><span>' +
        esc(d.fallbackMsg) +
        '</span><div style="display:flex;gap:8px;justify-content:flex-end;"><button class="btn btn-sm btn-teal" id="retryCloudBtn">' +
        esc(d.openCloudBtn) +
        '</button><button class="btn btn-sm btn-outline" id="dismissFallbackBtn">OK</button></div></div></div>';
      var rc = document.getElementById("retryCloudBtn");
      if (rc) {
        rc.onclick = function () {
          if (window.MemoryaAndroid && window.MemoryaAndroid.openCloudWorkspace) {
            window.MemoryaAndroid.openCloudWorkspace();
          }
        };
      }
      var db = document.getElementById("dismissFallbackBtn");
      if (db) {
        db.onclick = function () {
          bannerEl.dataset.dismissed = "1";
          bannerEl.innerHTML = "";
        };
      }
    }
  }

  function renderHome() {
    var d = dict();
    var mastered = state.words.filter(function (w) {
      return w.status === "mastered";
    }).length;
    var grammarDone = Object.keys(state.grammarProgress).filter(function (slug) {
      return state.grammarProgress[slug] && state.grammarProgress[slug].completed;
    }).length;
    var dueNow = state.words.filter(function (w) {
      return !w.nextDue || w.nextDue <= Date.now();
    }).length;

    return (
      '<section class="card card-hero">' +
        '<div class="row-between">' +
          '<span class="badge badge-teal">ANDROID OFFLINE + CLOUD</span>' +
          '<span class="badge badge-ochre">🔥 ' + (state.streakDays || 1) + '</span>' +
        '</div>' +
        '<h1 class="serif" style="margin:10px 0 6px;font-size:22px;line-height:1.2;">' + esc(d.heroTitle) + '</h1>' +
        '<p class="muted">' + esc(d.heroDesc) + '</p>' +
        '<div class="grid-2 mt-3">' +
          '<button class="btn btn-teal" id="homeStudyBtn">' + esc(d.quickStudy) + ' (' + dueNow + ')</button>' +
          '<button class="btn btn-primary" id="homeGrammarBtn">' + esc(d.quickGrammar) + '</button>' +
        '</div>' +
      '</section>' +
      '<section class="stats-grid">' +
        '<div class="stat-box"><div class="stat-val mono">' + state.words.length + '</div><div class="stat-lbl">' + esc(d.statWords) + '</div></div>' +
        '<div class="stat-box"><div class="stat-val mono" style="color:var(--teal)">' + mastered + '</div><div class="stat-lbl">' + esc(d.statMastered) + '</div></div>' +
        '<div class="stat-box"><div class="stat-val mono" style="color:var(--teal-dark)">' + grammarDone + '/36</div><div class="stat-lbl">' + esc(d.statGrammar) + '</div></div>' +
      '</section>' +
      '<section class="card">' +
        '<div class="row-between">' +
          '<div><div style="font-weight:700">' + esc(d.quickTables) + '</div><div class="small muted">Countable / Uncountable · Plurals · Verbs · Pairs</div></div>' +
          '<button class="btn btn-sm btn-outline" id="homeTablesBtn">→</button>' +
        '</div>' +
      '</section>' +
      '<section class="card">' +
        '<div style="font-weight:700">' + esc(d.cloudTitle) + '</div>' +
        '<p class="muted mt-1">' + esc(d.cloudDesc) + '</p>' +
        '<button class="btn btn-outline btn-full mt-2" id="homeCloudBtn">' + esc(d.openCloudBtn) + '</button>' +
      '</section>'
    );
  }

  function renderVocab() {
    var d = dict();
    var tabsHtml =
      '<div class="seg-tabs">' +
        '<button class="seg-btn ' + (state.vocabSubTab === "library" ? "active" : "") + '" data-vsub="library">' + esc(d.libTab) + ' (' + state.words.length + ')</button>' +
        '<button class="seg-btn ' + (state.vocabSubTab === "tables" ? "active" : "") + '" data-vsub="tables">' + esc(d.tablesTab) + ' (5)</button>' +
      '</div>';

    if (state.vocabSubTab === "tables") {
      var activePack =
        DATA.referencePacks.find(function (p) { return p.id === state.activePackId; }) ||
        DATA.referencePacks[0];

      var packChips = '<div class="chips-scroll">';
      for (var i = 0; i < DATA.referencePacks.length; i++) {
        var p = DATA.referencePacks[i];
        var pTitle = state.lang === "ru" ? p.titleRu : state.lang === "en" ? p.titleEn : p.titleUz;
        packChips +=
          '<button class="chip ' + (p.id === activePack.id ? "active" : "") + '" data-pack="' + esc(p.id) + '">' +
          esc(pTitle) + ' (' + p.items.length + ')' +
          '</button>';
      }
      packChips += '</div>';

      var packDict = state.dictionaries.find(function (dc) {
        return dc.packId === activePack.id || dc.title.toLowerCase() === activePack.dictionaryTitle.toLowerCase();
      });

      var tq = (state.tableSearchQuery || "").trim().toLowerCase();
      var rows = activePack.items.filter(function (it) {
        if (!tq) return true;
        return (
          it.word.toLowerCase().indexOf(tq) >= 0 ||
          it.helperForm.toLowerCase().indexOf(tq) >= 0 ||
          it.uzbekTranslation.toLowerCase().indexOf(tq) >= 0 ||
          it.russianTranslation.toLowerCase().indexOf(tq) >= 0
        );
      });

      var rowsHtml = '<div class="small muted mb-2">' + Math.min(rows.length, 60) + ' / ' + rows.length + ' entries</div>';
      var limitCount = Math.min(rows.length, 60);
      for (var r = 0; r < limitCount; r++) {
        var it = rows[r];
        rowsHtml +=
          '<div class="card">' +
            '<div class="row-between">' +
              '<div>' +
                '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
                  '<span class="serif" style="font-size:18px;font-weight:700">' + esc(it.word) + '</span>' +
                  '<span class="badge badge-teal">' + esc(it.cefrLevel) + '</span>' +
                  '<span class="badge">' + esc(it.tableTag) + '</span>' +
                '</div>' +
                '<div class="small mono muted mt-1">' + esc(it.ipa) + ' · ' + esc(it.helperForm) + '</div>' +
              '</div>' +
              '<button class="speak-btn" data-speak="' + esc(it.word) + '">🔊</button>' +
            '</div>' +
            '<div style="background:#f7f4ee;border-radius:12px;padding:10px;margin-top:10px;font-size:13px">' +
              '<div><strong style="color:var(--teal)">UZ:</strong> ' + esc(it.uzbekTranslation) + '</div>' +
              '<div><strong style="color:var(--ochre)">RU:</strong> ' + esc(it.russianTranslation) + '</div>' +
              '<div class="muted mt-1">' + esc(it.englishDefinition) + '</div>' +
            '</div>' +
            '<div style="display:flex;gap:8px;align-items:flex-start;margin-top:10px">' +
              '<button class="speak-btn" data-speak="' + esc(it.exampleSentence) + '">▶</button>' +
              '<div style="font-size:12px"><div style="font-weight:600">' + esc(it.exampleSentence) + '</div><div class="muted">' + esc(state.lang === "ru" ? it.exampleRussian : it.exampleUzbek) + '</div></div>' +
            '</div>' +
            '<div style="background:var(--ochre-soft);color:#7c4d12;border-radius:10px;padding:8px 10px;margin-top:8px;font-size:12px">' +
              '⚠ ' + esc(it.commonMistakes) +
            '</div>' +
          '</div>';
      }

      var subtitle = state.lang === "ru" ? activePack.subtitleRu : state.lang === "en" ? activePack.subtitleEn : activePack.subtitleUz;
      return (
        tabsHtml +
        packChips +
        '<div class="card card-hero">' +
          '<div style="font-weight:700;font-size:15px">' + esc(activePack.dictionaryTitle) + '</div>' +
          '<p class="muted mt-1">' + esc(subtitle) + '</p>' +
          '<div class="grid-2 mt-2">' +
            '<button class="btn btn-teal btn-sm" id="importPackBtn">' + esc(d.importTableBtn) + '</button>' +
            (packDict
              ? '<button class="btn btn-outline btn-sm" id="removePackBtn">' + esc(d.removeTableBtn) + '</button>'
              : '<div></div>') +
          '</div>' +
          '<input id="tableSearchInput" class="input mt-2" placeholder="' + esc(d.searchTables) + '" value="' + esc(state.tableSearchQuery) + '" />' +
        '</div>' +
        rowsHtml
      );
    }

    // Library sub-tab
    var dictChips =
      '<div class="chips-scroll">' +
      '<button class="chip ' + (state.activeDictId === "all" ? "active" : "") + '" data-dict="all">' + esc(d.allDicts) + ' (' + state.words.length + ')</button>';

    for (var k = 0; k < state.dictionaries.length; k++) {
      var sd = state.dictionaries[k];
      var cnt = state.words.filter(function (w) { return w.dictionaryId === sd.id; }).length;
      dictChips +=
        '<div style="display:inline-flex;align-items:center;flex-shrink:0">' +
          '<button class="chip ' + (state.activeDictId === sd.id ? "active" : "") + '" data-dict="' + esc(sd.id) + '" style="border-top-right-radius:0;border-bottom-right-radius:0;">' +
            esc(sd.title) + ' (' + cnt + ')' +
          '</button>' +
          '<button class="chip" data-del-dict="' + esc(sd.id) + '" style="border-top-left-radius:0;border-bottom-left-radius:0;border-left:none;color:var(--crimson);padding:6px 9px" aria-label="Delete ' + esc(sd.title) + '">✕</button>' +
        '</div>';
    }
    dictChips += '</div>';

    var q = (state.searchQuery || "").trim().toLowerCase();
    var filtered = state.words.filter(function (w) {
      if (state.activeDictId !== "all" && w.dictionaryId !== state.activeDictId) return false;
      if (!q) return true;
      return (
        w.word.toLowerCase().indexOf(q) >= 0 ||
        w.uzbekTranslation.toLowerCase().indexOf(q) >= 0 ||
        w.russianTranslation.toLowerCase().indexOf(q) >= 0
      );
    });

    var cardsHtml = "";
    for (var m = 0; m < Math.min(filtered.length, 80); m++) {
      var w = filtered[m];
      cardsHtml +=
        '<div class="card">' +
          '<div class="row-between">' +
            '<div>' +
              '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
                '<span class="serif" style="font-size:19px;font-weight:700">' + esc(w.word) + '</span>' +
                '<span class="badge badge-teal">' + esc(w.cefrLevel) + '</span>' +
                '<span class="badge">' + esc(w.partOfSpeech) + '</span>' +
              '</div>' +
              (w.ipa ? '<div class="small mono muted">' + esc(w.ipa) + '</div>' : '') +
            '</div>' +
            '<div style="display:flex;gap:6px">' +
              '<button class="speak-btn" data-speak="' + esc(w.word) + '">🔊</button>' +
              '<button class="speak-btn" style="background:var(--crimson-soft);border-color:#ebc2bf;color:var(--crimson)" data-del-word="' + esc(w.id) + '">🗑</button>' +
            '</div>' +
          '</div>' +
          '<div style="font-size:13px;margin-top:8px">' + esc(w.englishDefinition) + '</div>' +
          '<div style="background:#faf7f2;border-radius:12px;padding:9px;margin-top:8px;font-size:12px">' +
            '<div><strong style="color:var(--teal-dark)">UZ:</strong> ' + esc(w.uzbekTranslation) + '</div>' +
            '<div class="muted"><strong>RU:</strong> ' + esc(w.russianTranslation) + '</div>' +
          '</div>' +
        '</div>';
    }

    return (
      tabsHtml +
      '<div class="card stack">' +
        '<div style="display:flex;gap:8px">' +
          '<input id="newDictInput" class="input" placeholder="' + esc(d.newDictPlaceholder) + '" />' +
          '<button class="btn btn-primary btn-sm" id="createDictBtn">' + esc(d.createDictBtn) + '</button>' +
        '</div>' +
        dictChips +
        '<div style="display:flex;gap:8px">' +
          '<input id="vocabSearchInput" class="input" placeholder="' + esc(d.searchWords) + '" value="' + esc(state.searchQuery) + '" />' +
          '<button class="btn btn-teal btn-sm" id="openAddWordBtn">' + esc(d.addWordBtn) + '</button>' +
        '</div>' +
      '</div>' +
      (cardsHtml || '<div class="card muted" style="text-align:center">No words match your filter.</div>')
    );
  }

  function renderStudy() {
    var d = dict();
    var tablesBtnText = state.lang === "ru" ? "Таблицы" : state.lang === "en" ? "Tables" : "Jadvallar";
    var subTabs =
      '<div class="seg-tabs cols-3">' +
        '<button class="seg-btn ' + (state.studySubTab === "cards" ? "active" : "") + '" data-ssub="cards">' + esc(d.cardsTab) + '</button>' +
        '<button class="seg-btn ' + (state.studySubTab === "tables" ? "active" : "") + '" data-ssub="tables">' + esc(tablesBtnText) + '</button>' +
        '<button class="seg-btn ' + (state.studySubTab === "quiz" ? "active" : "") + '" data-ssub="quiz">' + esc(d.quizTab) + '</button>' +
      '</div>';

    if (state.studySubTab === "tables") {
      var tp = state.tableProgress || {};
      var pk = DATA.referencePacks.find(function (p) { return p.id === state.activePackId; }) || DATA.referencePacks[0];
      if (!pk) return subTabs + '<div class="card muted">No tables loaded.</div>';
      var unstudied = pk.items.filter(function (it) { return !tp[pk.id + "::" + it.word]; });
      var list = unstudied.length > 0 ? unstudied : pk.items;
      var item = list[tableCursor % list.length];
      var knownCount = pk.items.filter(function (it) { return Boolean(tp[pk.id + "::" + it.word]); }).length;
      var packChips = "";
      for (var pi = 0; pi < DATA.referencePacks.length; pi++) {
        var rp = DATA.referencePacks[pi];
        var rpTitle = state.lang === "ru" ? rp.titleRu : state.lang === "en" ? rp.titleEn : rp.titleUz;
        packChips += '<button class="chip ' + (rp.id === pk.id ? "active" : "") + '" data-pack="' + esc(rp.id) + '">' + esc(rpTitle) + '</button>';
      }
      var pkTitle = state.lang === "ru" ? pk.titleRu : state.lang === "en" ? pk.titleEn : pk.titleUz;
      var tCard =
        '<div class="card">' +
          '<div class="row-between"><b style="font-size:13px">' + esc(pkTitle) + '</b><span class="badge badge-teal">' + knownCount + '/' + pk.items.length + '</span></div>' +
          '<div class="chips mt-2">' + packChips + '</div>' +
        '</div>' +
        '<div class="flashcard mt-2">' +
          '<div class="row-between"><span class="badge badge-teal">' + esc(item.cefrLevel) + ' · ' + esc(item.tableTag || item.partOfSpeech) + '</span><button class="speak-btn" data-speak="' + esc(item.word) + '">🔊</button></div>' +
          '<div class="mt-2" style="text-align:center">' +
            '<div class="serif" style="font-size:30px;font-weight:700">' + esc(item.word) + '</div>' +
            (item.helperForm ? '<div class="badge mt-2" style="background:#edf6f5;color:#134a49">' + esc(item.helperForm) + '</div>' : '') +
            '<div class="muted small mt-2">' + esc(item.englishDefinition) + '</div>' +
          '</div>' +
          (!tableCardRevealed
            ? '<button class="btn btn-teal btn-full mt-3" id="revealTableCardBtn">' + esc(d.showAnswer) + '</button>'
            : '<div class="mt-3 stack">' +
                '<div style="background:var(--teal-soft);border-radius:12px;padding:10px"><b>UZ:</b> ' + esc(item.uzbekTranslation) + '</div>' +
                '<div style="background:#faf7f2;border-radius:12px;padding:10px"><b>RU:</b> ' + esc(item.russianTranslation) + '</div>' +
                (item.exampleSentence ? '<div style="font-size:12px;background:#fff;border:1px solid var(--border);border-radius:10px;padding:8px">' + esc(item.exampleSentence) + '</div>' : '') +
                (item.commonMistakes ? '<div style="font-size:12px;background:#fbf2e3;border-radius:10px;padding:8px;color:#7d490d">' + esc(item.commonMistakes) + '</div>' : '') +
                '<div class="seg-tabs mt-1">' +
                  '<button class="btn btn-warm btn-sm" data-tstud="skip">' + esc(d.again) + '</button>' +
                  '<button class="btn btn-teal btn-sm" data-tstud="known">' + esc(d.good) + ' ✓</button>' +
                '</div>' +
              '</div>') +
        '</div>';
      return subTabs + tCard;
    }

    if (state.studySubTab === "quiz") {
      if (!quizSession) {
        return (
          subTabs +
          '<div class="card" style="text-align:center;padding:24px 16px">' +
            '<h2 class="serif" style="margin:0 0 8px">Offline Vocabulary Quiz</h2>' +
            '<p class="muted">' + esc(state.words.length) + ' words available offline</p>' +
            '<button class="btn btn-teal btn-full mt-3" id="startVocabQuizBtn" ' + (state.words.length < 4 ? "disabled" : "") + '>' + esc(d.startQuizBtn) + '</button>' +
          '</div>'
        );
      }

      if (quizSession.done) {
        var pct = Math.round((quizSession.correct / quizSession.items.length) * 100);
        return (
          subTabs +
          '<div class="card card-hero" style="text-align:center;padding:24px 16px">' +
            '<span class="badge badge-teal" style="font-size:13px">' + quizSession.correct + ' / ' + quizSession.items.length + ' (' + pct + '%)</span>' +
            '<h2 class="serif mt-2">Quiz Completed</h2>' +
            '<button class="btn btn-teal btn-full mt-3" id="restartVocabQuizBtn">' + esc(d.retakeQuizBtn) + '</button>' +
          '</div>'
        );
      }

      var curQ = quizSession.items[quizSession.idx];
      var optsHtml = "";
      for (var oi = 0; oi < curQ.options.length; oi++) {
        optsHtml += '<button class="quiz-opt" data-vqopt="' + oi + '">' + esc(curQ.options[oi]) + '</button>';
      }
      return (
        subTabs +
        '<div class="card">' +
          '<div class="row-between"><span class="badge">' + (quizSession.idx + 1) + ' / ' + quizSession.items.length + '</span><button class="speak-btn" data-speak="' + esc(curQ.word) + '">🔊</button></div>' +
          '<h2 class="serif mt-2" style="font-size:26px">' + esc(curQ.word) + '</h2>' +
          '<div class="muted small">' + esc(curQ.englishDefinition) + '</div>' +
          '<div class="mt-2">' + optsHtml + '</div>' +
        '</div>'
      );
    }

    // Flashcards mode
    var dueCards = state.words.filter(function (w) {
      return !w.nextDue || w.nextDue <= Date.now();
    });
    var card = dueCards[0];
    if (!card) {
      return (
        subTabs +
        '<div class="card" style="text-align:center;padding:26px 16px">' +
          '<h2 class="serif" style="margin:0 0 8px">' + esc(d.noDueTitle) + '</h2>' +
          '<p class="muted">' + esc(d.noDueDesc) + '</p>' +
          '<button class="btn btn-outline btn-full mt-3" id="resetDeckBtn">' + esc(d.resetDeckBtn) + '</button>' +
        '</div>'
      );
    }

    var body =
      '<div class="flashcard">' +
        '<div class="row-between">' +
          '<span class="badge badge-teal">' + esc(card.cefrLevel) + ' · ' + esc(card.partOfSpeech) + '</span>' +
          '<span class="badge">' + dueCards.length + ' due</span>' +
        '</div>' +
        '<div class="mt-3" style="text-align:center">' +
          '<div class="serif" style="font-size:32px;font-weight:700">' + esc(card.word) + '</div>' +
          (card.ipa ? '<div class="mono muted mt-1">' + esc(card.ipa) + '</div>' : '') +
          '<div style="display:flex;justify-content:center;gap:8px;margin-top:12px">' +
            '<button class="speak-btn" data-speak="' + esc(card.word) + '" data-acc="us">🔊 US</button>' +
            '<button class="speak-btn" data-speak="' + esc(card.word) + '" data-acc="gb">🔊 UK</button>' +
            '<button class="speak-btn" data-speak="' + esc(card.word) + '" data-rate="slow">🐢 0.75x</button>' +
          '</div>' +
        '</div>';

    if (!cardRevealed) {
      body +=
        '<button class="btn btn-teal btn-full mt-3" id="revealCardBtn">' + esc(d.showAnswer) + '</button>';
    } else {
      body +=
        '<div class="mt-3 stack">' +
          '<div style="font-size:14px">' + esc(card.englishDefinition) + '</div>' +
          '<div style="background:var(--teal-soft);border:1px solid var(--teal-border);border-radius:14px;padding:12px">' +
            '<div class="small" style="font-weight:700;color:var(--teal-dark)">UZ</div>' +
            '<div style="font-weight:600;margin-top:2px">' + esc(card.uzbekTranslation) + '</div>' +
          '</div>' +
          '<div style="background:#faf7f2;border:1px solid var(--border);border-radius:14px;padding:12px">' +
            '<div class="small muted" style="font-weight:700">RU</div>' +
            '<div style="font-weight:600;margin-top:2px">' + esc(card.russianTranslation) + '</div>' +
          '</div>' +
          (card.exampleEn
            ? '<div style="display:flex;gap:8px;align-items:flex-start;background:#fff;border:1px solid var(--border);border-radius:12px;padding:10px">' +
                '<button class="speak-btn" data-speak="' + esc(card.exampleEn) + '">▶</button>' +
                '<div style="font-size:12px"><div>' + esc(card.exampleEn) + '</div><div class="muted">' + esc(card.exampleUz) + '</div></div>' +
              '</div>'
            : '') +
          '<div class="seg-tabs cols-3 mt-1">' +
            '<button class="btn btn-danger btn-sm" data-ratecard="again">' + esc(d.again) + '</button>' +
            '<button class="btn btn-warm btn-sm" data-ratecard="good">' + esc(d.good) + '</button>' +
            '<button class="btn btn-teal btn-sm" data-ratecard="easy">' + esc(d.easy) + '</button>' +
          '</div>' +
        '</div>';
    }
    body += '</div>';
    return subTabs + body;
  }

  function renderGrammar() {
    var d = dict();

    if (state.activeLessonSlug) {
      var lesson = DATA.grammar.find(function (l) { return l.slug === state.activeLessonSlug; });
      if (lesson) {
        var title = state.lang === "ru" ? lesson.titleRu : state.lang === "en" ? lesson.titleEn : lesson.titleUz;
        var exp = state.lang === "ru" ? lesson.explanationRu : state.lang === "en" ? lesson.explanationEn : lesson.explanationUz;
        var lProg = state.grammarProgress[lesson.slug];

        var exHtml = "";
        for (var i = 0; i < lesson.examples.length; i++) {
          var ex = lesson.examples[i];
          exHtml +=
            '<div style="display:flex;gap:8px;align-items:flex-start;background:#fcfaf6;border:1px solid var(--border);border-radius:12px;padding:10px">' +
              '<button class="speak-btn" data-speak="' + esc(ex.en) + '">🔊</button>' +
              '<div style="font-size:12px"><div style="font-weight:600;font-size:13px">' + esc(ex.en) + '</div><div style="color:var(--teal-dark)">UZ: ' + esc(ex.uz) + '</div><div class="muted">RU: ' + esc(ex.ru) + '</div></div>' +
            '</div>';
        }

        var misHtml = "";
        for (var j = 0; j < lesson.commonMistakes.length; j++) {
          var m = lesson.commonMistakes[j];
          var rsn = state.lang === "ru" ? m.reasonRu : state.lang === "en" ? m.reasonEn : m.reasonUz;
          misHtml +=
            '<div style="background:var(--ochre-soft);border:1px solid var(--ochre-border);border-radius:12px;padding:10px;font-size:12px">' +
              '<div style="color:var(--crimson)"><s>' + esc(m.wrong) + '</s></div>' +
              '<div style="color:var(--sage);font-weight:700;margin-top:3px">✓ ' + esc(m.right) + '</div>' +
              '<div class="muted mt-1">' + esc(rsn) + '</div>' +
            '</div>';
        }

        var correctCnt = 0;
        var allAnswered = lesson.quizQuestions.every(function (q, qidx) {
          var ans = lessonQuizAnswers[qidx];
          if (ans === q.correctIndex) correctCnt += 1;
          return typeof ans === "number";
        });
        var scorePct = Math.round((correctCnt / Math.max(1, lesson.quizQuestions.length)) * 100);

        var qHtml = "";
        for (var qi = 0; qi < lesson.quizQuestions.length; qi++) {
          var q = lesson.quizQuestions[qi];
          var sel = lessonQuizAnswers[qi];
          var qExp = state.lang === "ru" ? q.explanationRu : state.lang === "en" ? q.explanationEn : q.explanationUz;
          qHtml += '<div style="margin-top:12px"><div style="font-weight:600;font-size:13px">' + (qi + 1) + '. ' + esc(q.prompt) + '</div>';
          for (var oi = 0; oi < q.options.length; oi++) {
            var cls = "quiz-opt";
            if (!lessonQuizSubmitted && sel === oi) cls += " selected";
            if (lessonQuizSubmitted && oi === q.correctIndex) cls += " correct";
            else if (lessonQuizSubmitted && sel === oi && oi !== q.correctIndex) cls += " wrong";
            qHtml += '<button class="' + cls + '" ' + (lessonQuizSubmitted ? "disabled" : "") + ' data-lq="' + qi + '" data-lo="' + oi + '">' +
              '<span>' + String.fromCharCode(65 + oi) + '. ' + esc(q.options[oi]) + '</span></button>';
          }
          if (lessonQuizSubmitted) {
            qHtml += '<div style="font-size:12px;background:#f7f4ee;padding:8px 10px;border-radius:10px;margin-top:6px;color:var(--ink-muted)">' + esc(qExp) + '</div>';
          }
          qHtml += '</div>';
        }

        return (
          '<button class="btn btn-outline btn-sm" id="backGrammarBtn">' + esc(d.backToGrammar) + '</button>' +
          '<div class="card">' +
            '<div class="row-between"><span class="badge badge-teal">' + esc(lesson.cefrLevel) + ' · Part ' + lesson.partNumber + '</span>' +
            (lProg ? '<span class="badge badge-sage">Best: ' + lProg.bestScorePct + '%</span>' : '') + '</div>' +
            '<h1 class="serif mt-2" style="font-size:21px;margin-bottom:6px">' + esc(title) + '</h1>' +
            '<div class="mono" style="background:var(--teal-soft);color:var(--teal-dark);padding:10px;border-radius:12px;font-size:12px;font-weight:700">' + esc(lesson.formula) + '</div>' +
            '<p style="font-size:14px;margin-top:10px">' + esc(exp) + '</p>' +
          '</div>' +
          '<div class="card stack"><div style="font-weight:700">' + esc(d.examplesLbl) + '</div>' + exHtml + '</div>' +
          '<div class="card stack"><div style="font-weight:700">' + esc(d.mistakesLbl) + '</div>' + misHtml + '</div>' +
          '<div class="card">' +
            '<div style="font-weight:700;font-size:15px">' + esc(d.quizTitle) + '</div>' +
            (lessonQuizSubmitted
              ? '<div class="badge ' + (scorePct >= 60 ? "badge-sage" : "badge-ochre") + ' mt-2" style="font-size:13px">' + correctCnt + ' / ' + lesson.quizQuestions.length + ' (' + scorePct + '%)</div>'
              : '') +
            qHtml +
            '<div class="mt-3">' +
              (lessonQuizSubmitted
                ? '<button class="btn btn-outline btn-full" id="retakeLessonQuizBtn">' + esc(d.retakeQuizBtn) + '</button>'
                : '<button class="btn btn-teal btn-full" id="submitLessonQuizBtn" ' + (allAnswered ? "" : "disabled") + '>' + esc(d.checkQuizBtn) + '</button>') +
            '</div>' +
          '</div>'
        );
      }
    }

    var levels = ["A1", "A2", "B1", "B2", "C1", "C2"];
    var chips = '<div class="chips-scroll">';
    for (var li = 0; li < levels.length; li++) {
      var lvl = levels[li];
      var lvlLessons = DATA.grammar.filter(function (g) { return g.cefrLevel === lvl; });
      var done = lvlLessons.filter(function (g) { return state.grammarProgress[g.slug] && state.grammarProgress[g.slug].completed; }).length;
      chips += '<button class="chip ' + (state.activeCefr === lvl ? "active" : "") + '" data-cefr="' + lvl + '">' + lvl + ' (' + done + '/' + lvlLessons.length + ')</button>';
    }
    chips += '</div>';

    var currentList = DATA.grammar.filter(function (g) { return g.cefrLevel === state.activeCefr; });
    var listHtml = "";
    for (var gi = 0; gi < currentList.length; gi++) {
      var gl = currentList[gi];
      var gTitle = state.lang === "ru" ? gl.titleRu : state.lang === "en" ? gl.titleEn : gl.titleUz;
      var gSum = state.lang === "ru" ? gl.summaryRu : state.lang === "en" ? gl.summaryEn : gl.summaryUz;
      var gp = state.grammarProgress[gl.slug];
      listHtml +=
        '<div class="card">' +
          '<div class="row-between">' +
            '<span class="badge badge-teal">Part ' + gl.partNumber + '</span>' +
            (gp ? '<span class="badge ' + (gp.completed ? "badge-sage" : "badge-ochre") + '">Best: ' + gp.bestScorePct + '%</span>' : '<span class="badge">5 Qs</span>') +
          '</div>' +
          '<div class="serif mt-2" style="font-size:17px;font-weight:700">' + esc(gTitle) + '</div>' +
          '<p class="muted mt-1">' + esc(gSum) + '</p>' +
          '<div class="mono small mt-2" style="background:#f7f4ee;padding:7px 9px;border-radius:10px;color:var(--teal-dark)">' + esc(gl.formula) + '</div>' +
          '<button class="btn btn-teal btn-sm btn-full mt-2" data-lesson="' + esc(gl.slug) + '">→</button>' +
        '</div>';
    }

    return (
      '<div class="card card-hero"><h1 class="serif" style="margin:0;font-size:20px">' + esc(d.grammarPlanTitle) + '</h1><div class="muted mt-1">36 lessons · 180 offline mastery questions</div></div>' +
      chips +
      listHtml
    );
  }

  function renderCloud() {
    var d = dict();
    var online = isDeviceOnline();
    return (
      '<div class="card card-hero">' +
        '<div class="row-between"><span class="badge badge-teal">EMIRAI &amp; CLOUD SYNC</span><span class="badge ' + (online ? "badge-sage" : "badge-ochre") + '">' + esc(online ? d.online : d.offline) + '</span></div>' +
        '<h2 class="serif mt-2" style="margin-bottom:6px">' + esc(d.cloudTitle) + '</h2>' +
        '<p class="muted">' + esc(d.cloudDesc) + '</p>' +
        '<button class="btn btn-teal btn-full mt-3" id="launchCloudBtn">' + esc(d.openCloudBtn) + '</button>' +
        (!online ? '<p class="small muted mt-1">' + esc(d.needInternet) + '</p>' : '') +
      '</div>' +
      '<div class="card">' +
        '<div style="font-weight:700">' + esc(d.ttsTestTitle) + '</div>' +
        '<div class="seg-tabs cols-3 mt-2">' +
          '<button class="speak-btn" data-speak="Consistent practice builds fluent English." data-acc="us">🔊 US</button>' +
          '<button class="speak-btn" data-speak="Consistent practice builds fluent English." data-acc="gb">🔊 UK</button>' +
          '<button class="speak-btn" data-speak="Consistent practice builds fluent English." data-rate="slow">🐢 Slow</button>' +
        '</div>' +
      '</div>' +
      '<div class="card stack">' +
        '<div style="font-weight:700">' + esc(d.backupTitle) + '</div>' +
        '<button class="btn btn-outline btn-sm" id="copyBackupBtn">' + esc(d.exportBackup) + '</button>' +
        '<textarea id="backupInput" class="textarea mono" style="font-size:11px" placeholder="{ ... }"></textarea>' +
        '<button class="btn btn-primary btn-sm" id="restoreBackupBtn">' + esc(d.importBackup) + '</button>' +
      '</div>'
    );
  }

  function openAddWordModal() {
    var root = document.getElementById("modalRoot");
    var opts = "";
    for (var i = 0; i < state.dictionaries.length; i++) {
      opts += '<option value="' + esc(state.dictionaries[i].id) + '">' + esc(state.dictionaries[i].title) + '</option>';
    }
    root.innerHTML =
      '<div class="modal-sheet stack">' +
        '<div class="row-between"><strong style="font-size:16px">Add Word Offline</strong><button class="btn btn-sm btn-outline" id="closeModalBtn">✕</button></div>' +
        '<input id="awWord" class="input" placeholder="English word or phrase *" />' +
        '<div class="grid-2">' +
          '<select id="awLevel" class="select"><option>A1</option><option>A2</option><option selected>B1</option><option>B2</option><option>C1</option><option>C2</option></select>' +
          '<input id="awPos" class="input" value="noun" placeholder="POS (noun/verb...)" />' +
        '</div>' +
        '<select id="awDict" class="select"><option value="">— Dictionary —</option>' + opts + '</select>' +
        '<input id="awDef" class="input" placeholder="English definition *" />' +
        '<input id="awUz" class="input" placeholder="O\'zbekcha tarjima *" />' +
        '<input id="awRu" class="input" placeholder="Русский перевод" />' +
        '<input id="awEx" class="input" placeholder="Example sentence (optional)" />' +
        '<button class="btn btn-teal btn-full" id="saveWordModalBtn">Save Offline</button>' +
      '</div>';
    root.classList.remove("hidden");
    document.getElementById("closeModalBtn").onclick = function () {
      root.classList.add("hidden");
    };
    document.getElementById("saveWordModalBtn").onclick = function () {
      var word = document.getElementById("awWord").value.trim();
      var uz = document.getElementById("awUz").value.trim();
      var def = document.getElementById("awDef").value.trim();
      if (!word || !uz || !def) {
        toast("Word, English definition, and Uzbek translation are required.");
        return;
      }
      state.words.unshift({
        id: uid(),
        word: word,
        lemma: word.toLowerCase(),
        ipa: "",
        partOfSpeech: document.getElementById("awPos").value.trim() || "noun",
        cefrLevel: document.getElementById("awLevel").value || "B1",
        englishDefinition: def,
        uzbekTranslation: uz,
        russianTranslation: document.getElementById("awRu").value.trim() || uz,
        exampleEn: document.getElementById("awEx").value.trim(),
        exampleUz: "",
        dictionaryId: document.getElementById("awDict").value || null,
        sourceType: "user",
        status: "new",
        reps: 0,
        nextDue: 0,
      });
      saveState();
      root.classList.add("hidden");
      render();
      toast("Saved offline!");
    };
  }

  function openDeleteDictModal(dictId) {
    var d = dict();
    var target = state.dictionaries.find(function (dc) { return dc.id === dictId; });
    if (!target) return;
    var root = document.getElementById("modalRoot");
    root.innerHTML =
      '<div class="modal-sheet stack">' +
        '<strong>' + esc(d.deleteDictPrompt) + ': ' + esc(target.title) + '</strong>' +
        '<button class="btn btn-outline btn-full" id="delKeepBtn">' + esc(d.deleteKeepWords) + '</button>' +
        '<button class="btn btn-danger btn-full" id="delAllBtn">' + esc(d.deleteWithWords) + '</button>' +
        '<button class="btn btn-sm btn-outline btn-full" id="cancelDelBtn">' + esc(d.cancel) + '</button>' +
      '</div>';
    root.classList.remove("hidden");

    document.getElementById("cancelDelBtn").onclick = function () {
      root.classList.add("hidden");
    };
    document.getElementById("delKeepBtn").onclick = function () {
      state.words.forEach(function (w) {
        if (w.dictionaryId === dictId) w.dictionaryId = null;
      });
      state.dictionaries = state.dictionaries.filter(function (dc) { return dc.id !== dictId; });
      if (state.activeDictId === dictId) state.activeDictId = "all";
      saveState();
      root.classList.add("hidden");
      render();
    };
    document.getElementById("delAllBtn").onclick = function () {
      state.words = state.words.filter(function (w) { return w.dictionaryId !== dictId; });
      state.dictionaries = state.dictionaries.filter(function (dc) { return dc.id !== dictId; });
      if (state.activeDictId === dictId) state.activeDictId = "all";
      saveState();
      root.classList.add("hidden");
      render();
    };
  }

  function bindHandlers() {
    var main = document.getElementById("mainContent");

    main.onclick = function (e) {
      var target = e.target.closest("button");
      if (!target) return;

      if (target.hasAttribute("data-speak")) {
        speakText(target.getAttribute("data-speak"), target.getAttribute("data-acc"), target.getAttribute("data-rate"));
        return;
      }

      if (target.id === "homeStudyBtn") { state.tab = "study"; saveState(); render(); return; }
      if (target.id === "homeGrammarBtn") { state.tab = "grammar"; saveState(); render(); return; }
      if (target.id === "homeTablesBtn") { state.tab = "vocab"; state.vocabSubTab = "tables"; saveState(); render(); return; }
      if (target.id === "homeCloudBtn" || target.id === "launchCloudBtn") {
        if (window.MemoryaAndroid && window.MemoryaAndroid.openCloudWorkspace) {
          window.MemoryaAndroid.openCloudWorkspace();
        } else {
          window.open("https://memorya-phi.vercel.app/dashboard", "_blank");
        }
        return;
      }

      if (target.hasAttribute("data-vsub")) {
        state.vocabSubTab = target.getAttribute("data-vsub");
        saveState();
        render();
        return;
      }
      if (target.hasAttribute("data-ssub")) {
        state.studySubTab = target.getAttribute("data-ssub");
        cardRevealed = false;
        saveState();
        render();
        return;
      }
      if (target.hasAttribute("data-pack")) {
        state.activePackId = target.getAttribute("data-pack");
        state.tableSearchQuery = "";
        saveState();
        render();
        return;
      }
      if (target.hasAttribute("data-dict")) {
        state.activeDictId = target.getAttribute("data-dict");
        saveState();
        render();
        return;
      }
      if (target.hasAttribute("data-del-dict")) {
        openDeleteDictModal(target.getAttribute("data-del-dict"));
        return;
      }
      if (target.hasAttribute("data-del-word")) {
        var wid = target.getAttribute("data-del-word");
        state.words = state.words.filter(function (w) { return w.id !== wid; });
        saveState();
        render();
        return;
      }

      if (target.id === "createDictBtn") {
        var inp = document.getElementById("newDictInput");
        var title = inp ? inp.value.trim() : "";
        if (title.length < 2) return;
        state.dictionaries.unshift({ id: uid(), title: title, sourceType: "user", packId: null });
        saveState();
        render();
        toast("Dictionary created!");
        return;
      }

      if (target.id === "openAddWordBtn") {
        openAddWordModal();
        return;
      }

      if (target.id === "importPackBtn") {
        var pack = DATA.referencePacks.find(function (p) { return p.id === state.activePackId; });
        if (!pack) return;
        var existingDict = state.dictionaries.find(function (dc) {
          return dc.packId === pack.id || dc.title.toLowerCase() === pack.dictionaryTitle.toLowerCase();
        });
        var dictId = existingDict ? existingDict.id : uid();
        if (!existingDict) {
          state.dictionaries.unshift({ id: dictId, title: pack.dictionaryTitle, sourceType: "cefr", packId: pack.id });
        }
        var seen = {};
        state.words.forEach(function (w) { seen[w.word.toLowerCase()] = true; });
        var added = 0;
        pack.items.forEach(function (it) {
          if (seen[it.word.toLowerCase()]) return;
          seen[it.word.toLowerCase()] = true;
          added += 1;
          state.words.unshift({
            id: uid(),
            word: it.word,
            lemma: it.lemma,
            ipa: it.ipa,
            partOfSpeech: it.partOfSpeech,
            cefrLevel: it.cefrLevel,
            englishDefinition: it.englishDefinition,
            uzbekTranslation: it.uzbekTranslation,
            russianTranslation: it.russianTranslation,
            exampleEn: it.exampleSentence,
            exampleUz: it.exampleUzbek,
            dictionaryId: dictId,
            sourceType: "cefr",
            status: "new",
            reps: 0,
            nextDue: 0,
          });
        });
        saveState();
        render();
        toast("+" + added + " words added offline!");
        return;
      }

      if (target.id === "removePackBtn") {
        var pk = DATA.referencePacks.find(function (p) { return p.id === state.activePackId; });
        var dc = state.dictionaries.find(function (x) { return x.packId === pk.id || x.title.toLowerCase() === pk.dictionaryTitle.toLowerCase(); });
        if (dc) {
          state.words = state.words.filter(function (w) { return w.dictionaryId !== dc.id; });
          state.dictionaries = state.dictionaries.filter(function (x) { return x.id !== dc.id; });
          saveState();
          render();
          toast("Removed dictionary!");
        }
        return;
      }

      if (target.id === "revealCardBtn") {
        cardRevealed = true;
        render();
        return;
      }

      if (target.hasAttribute("data-ratecard")) {
        var rating = target.getAttribute("data-ratecard");
        var due = state.words.filter(function (w) { return !w.nextDue || w.nextDue <= Date.now(); });
        var active = due[0];
        if (active) {
          haptic();
          recordStudyDay();
          active.reps = (active.reps || 0) + 1;
          if (rating === "again") {
            active.status = "learning";
            active.nextDue = Date.now() + 60 * 1000;
          } else if (rating === "good") {
            active.status = active.reps >= 2 ? "mastered" : "reviewing";
            active.nextDue = Date.now() + 12 * 3600 * 1000;
          } else {
            active.status = "mastered";
            active.nextDue = Date.now() + 72 * 3600 * 1000;
          }
          saveState();
          cardRevealed = false;
          render();
        }
        return;
      }

      if (target.id === "resetDeckBtn") {
        state.words.forEach(function (w) { w.nextDue = 0; });
        saveState();
        cardRevealed = false;
        render();
        return;
      }

      if (target.id === "revealTableCardBtn") {
        tableCardRevealed = true;
        render();
        return;
      }

      if (target.hasAttribute("data-tstud")) {
        var mode = target.getAttribute("data-tstud");
        var pkNow = DATA.referencePacks.find(function (p) { return p.id === state.activePackId; }) || DATA.referencePacks[0];
        if (pkNow) {
          var tpNow = state.tableProgress || {};
          var unstudiedNow = pkNow.items.filter(function (it) { return !tpNow[pkNow.id + "::" + it.word]; });
          var listNow = unstudiedNow.length > 0 ? unstudiedNow : pkNow.items;
          var itemNow = listNow[tableCursor % listNow.length];
          if (itemNow && mode === "known") {
            tpNow[pkNow.id + "::" + itemNow.word] = true;
            state.tableProgress = tpNow;
            recordStudyDay();
            saveState();
          } else {
            tableCursor += 1;
          }
          haptic();
          tableCardRevealed = false;
          render();
        }
        return;
      }

      if (target.id === "startVocabQuizBtn" || target.id === "restartVocabQuizBtn") {
        var pool = state.words.slice().sort(function () { return 0.5 - Math.random(); }).slice(0, 8);
        var items = pool.map(function (w) {
          var correct = state.lang === "ru" ? w.russianTranslation : w.uzbekTranslation;
          var distractors = state.words
            .filter(function (x) { return x.id !== w.id; })
            .sort(function () { return 0.5 - Math.random(); })
            .slice(0, 3)
            .map(function (x) { return state.lang === "ru" ? x.russianTranslation : x.uzbekTranslation; });
          var opts = [correct].concat(distractors).sort(function () { return 0.5 - Math.random(); });
          return { word: w.word, englishDefinition: w.englishDefinition, correct: correct, options: opts };
        });
        quizSession = { items: items, idx: 0, correct: 0, done: false };
        render();
        return;
      }

      if (target.hasAttribute("data-vqopt") && quizSession && !quizSession.done) {
        var pick = Number(target.getAttribute("data-vqopt"));
        var qItem = quizSession.items[quizSession.idx];
        if (qItem.options[pick] === qItem.correct) {
          quizSession.correct += 1;
          haptic();
        }
        if (quizSession.idx + 1 >= quizSession.items.length) {
          quizSession.done = true;
          recordStudyDay();
        } else {
          quizSession.idx += 1;
        }
        render();
        return;
      }

      if (target.hasAttribute("data-cefr")) {
        state.activeCefr = target.getAttribute("data-cefr");
        saveState();
        render();
        return;
      }

      if (target.hasAttribute("data-lesson")) {
        state.activeLessonSlug = target.getAttribute("data-lesson");
        lessonQuizAnswers = {};
        lessonQuizSubmitted = false;
        saveState();
        render();
        window.scrollTo(0, 0);
        return;
      }

      if (target.id === "backGrammarBtn") {
        state.activeLessonSlug = null;
        lessonQuizAnswers = {};
        lessonQuizSubmitted = false;
        saveState();
        render();
        return;
      }

      if (target.hasAttribute("data-lq") && !lessonQuizSubmitted) {
        var qi = Number(target.getAttribute("data-lq"));
        var oi = Number(target.getAttribute("data-lo"));
        lessonQuizAnswers[qi] = oi;
        render();
        return;
      }

      if (target.id === "submitLessonQuizBtn") {
        var lesson = DATA.grammar.find(function (l) { return l.slug === state.activeLessonSlug; });
        if (!lesson) return;
        lessonQuizSubmitted = true;
        var right = 0;
        lesson.quizQuestions.forEach(function (q, idx) {
          if (lessonQuizAnswers[idx] === q.correctIndex) right += 1;
        });
        var pct = Math.round((right / Math.max(1, lesson.quizQuestions.length)) * 100);
        var prev = state.grammarProgress[lesson.slug];
        var best = Math.max(prev ? prev.bestScorePct : 0, pct);
        state.grammarProgress[lesson.slug] = {
          completed: (prev && prev.completed) || best >= 60,
          bestScorePct: best,
          attempts: (prev ? prev.attempts : 0) + 1,
        };
        recordStudyDay();
        saveState();
        render();
        return;
      }

      if (target.id === "retakeLessonQuizBtn") {
        lessonQuizAnswers = {};
        lessonQuizSubmitted = false;
        render();
        return;
      }

      if (target.id === "copyBackupBtn") {
        var json = JSON.stringify({
          dictionaries: state.dictionaries,
          words: state.words,
          grammarProgress: state.grammarProgress,
          streakDays: state.streakDays,
        });
        var box = document.getElementById("backupInput");
        if (box) box.value = json;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(json).then(function () { toast("Copied JSON!"); }).catch(function () {});
        } else {
          toast("JSON generated in box below.");
        }
        return;
      }

      if (target.id === "restoreBackupBtn") {
        var inpBox = document.getElementById("backupInput");
        try {
          var restored = JSON.parse(inpBox.value);
          if (Array.isArray(restored.words)) state.words = restored.words;
          if (Array.isArray(restored.dictionaries)) state.dictionaries = restored.dictionaries;
          if (restored.grammarProgress) state.grammarProgress = restored.grammarProgress;
          saveState();
          render();
          toast("Restored backup!");
        } catch (err) {
          toast("Invalid JSON backup.");
        }
      }
    };

    var vSearch = document.getElementById("vocabSearchInput");
    if (vSearch) {
      vSearch.oninput = function () {
        state.searchQuery = vSearch.value;
        var pos = vSearch.selectionStart;
        render();
        var nextInp = document.getElementById("vocabSearchInput");
        if (nextInp) {
          nextInp.focus();
          try { nextInp.setSelectionRange(pos, pos); } catch (e) {}
        }
      };
    }

    var tSearch = document.getElementById("tableSearchInput");
    if (tSearch) {
      tSearch.oninput = function () {
        state.tableSearchQuery = tSearch.value;
        var pos = tSearch.selectionStart;
        render();
        var nextInp = document.getElementById("tableSearchInput");
        if (nextInp) {
          nextInp.focus();
          try { nextInp.setSelectionRange(pos, pos); } catch (e) {}
        }
      };
    }
  }

  function render() {
    updateChrome();
    var main = document.getElementById("mainContent");
    if (state.tab === "vocab") main.innerHTML = renderVocab();
    else if (state.tab === "study") main.innerHTML = renderStudy();
    else if (state.tab === "grammar") main.innerHTML = renderGrammar();
    else if (state.tab === "cloud") main.innerHTML = renderCloud();
    else main.innerHTML = renderHome();
    bindHandlers();
  }

  document.getElementById("langBtn").onclick = function () {
    state.lang = state.lang === "uz" ? "en" : state.lang === "en" ? "ru" : "uz";
    saveState();
    render();
  };

  document.getElementById("netBadge").onclick = function () {
    updateChrome();
    toast(isDeviceOnline() ? dict().online : dict().offline);
  };

  var bottomBtns = document.querySelectorAll(".nav-item");
  for (var i = 0; i < bottomBtns.length; i++) {
    bottomBtns[i].onclick = function () {
      state.tab = this.getAttribute("data-tab");
      cardRevealed = false;
      saveState();
      render();
      window.scrollTo(0, 0);
    };
  }

  window.addEventListener("online", updateChrome);
  window.addEventListener("offline", updateChrome);
  render();
})();
