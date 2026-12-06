import { state } from "./state.js";

export const DEFAULT_LANG = "tr";
export const STORAGE_LANG_KEY = "gdd_lang";

const translations = {
  tr: {
    // Common & Header
    appTitle: "GDD / TDD Karar Paneli",
    loadingDashboard: "Panel yükleniyor...",
    roleSelectAria: "Rolünüzü seçin",
    rolePlaceholder: "-- Rolünüzü seçin --",
    roleInUseSuffix: "(Kullanımda)",
    themeLightBtn: "☀ Açık",
    themeDarkBtn: "🌙 Koyu",
    themeSwitchToLight: "Açık Temaya Geç",
    themeSwitchToDark: "Koyu Temaya Geç",
    langToggleLabel: "🌐 TR",
    langToggleTitle: "İngilizceye geç (EN)",
    adminBtn: "🔒 Admin",
    adminDisabledTitle: "Admin girişi için js/firebase-config.js dosyasını yapılandırın",
    adminBadge: "Admin",
    logoutBtn: "Çıkış",
    cancelBtn: "İptal",
    saveBtn: "Kaydet",
    confirmBtn: "Onayla",
    deleteBtn: "Sil",
    closeModalAria: "Pencereyi kapat",
    workingLabel: "İşleniyor...",
    backToHome: "← Ana Sayfaya Dön",
    customOptionLabel: "Özel",

    // Auth Modal & Toasts
    adminSignInTitle: "Admin Girişi",
    emailLabel: "E-posta",
    emailPlaceholder: "admin@studyo.com",
    passwordLabel: "Şifre",
    passwordPlaceholder: "Şifrenizi girin",
    signInBtn: "Giriş Yap",
    signingInBtn: "Giriş yapılıyor...",
    authEnterBoth: "Lütfen hem e-posta hem de şifre girin.",
    authInvalidCreds: "E-posta veya şifre hatalı.",
    authInvalidEmail: "Lütfen geçerli bir e-posta adresi girin.",
    authTooMany: "Çok fazla başarısız deneme. Lütfen daha sonra tekrar deneyin.",
    authNetworkError: "Ağ hatası. İnternet bağlantınızı kontrol edip tekrar deneyin.",
    authGenericError: "Giriş yapılamadı. Lütfen tekrar deneyin.",
    signedInAdminToast: "Admin olarak giriş yapıldı",
    signedOutAdminToast: "Admin oturumu kapatıldı",
    signOutFailedToast: "Çıkış yapılamadı",

    // Role Selection & Collision Modal
    roleSetToast: "Rol \"{role}\" olarak ayarlandı",
    roleClearedToast: "Rol seçimi temizlendi",
    roleCollisionTitle: "Rol Zaten Kullanımda",
    roleCollisionMsgWithSuggestion:
      "\"{role}\" başka bir cihazda/oturumda kullanımda görünüyor. Farklı bir kişiyseniz boş olan \"{suggested}\" rolünü seçebilirsiniz. Yeni bir cihazdan giren aynı kişiyseniz bu rolü devralabilirsiniz.",
    roleCollisionMsgNoSuggestion:
      "\"{role}\" başka bir cihazda/oturumda kullanımda görünüyor. Farklı bir kişiyseniz lütfen boş bir rol seçin. Aynı kişiyseniz bu rolü devralabilirsiniz.",
    useSuggestedRoleBtn: "\"{suggested}\" Seç",
    takeOverRoleBtn: "Yine de Devral",
    defaultRolesSavedToast: "Varsayılan roller Firebase'e kaydedildi!",
    defaultRolesSaveErrorToast: "Varsayılan roller Firebase'e kaydedilemedi.",

    // Home Dashboard
    firebaseConfigRequiredTitle: "Firebase yapılandırması gerekli",
    firebaseConfigRequiredBody:
      "Mekanikleri yüklemek için js/firebase-config.js dosyasına Firebase proje bilgilerinizi ekleyin.",
    firebaseConnectingTitle: "Firebase Realtime Database'e bağlanılıyor...",
    firebaseConnectingBody:
      "Bağlantı kurulduğunda canlı veriler otomatik olarak görünecektir.",
    adminToolsLabel: "Admin Araçları",
    createDraftBtn: "+ Taslak Oluştur",
    uploadJsonBtn: "⬆ JSON Yükle",
    manageRolesBtn: "⚙ Rolleri Yönet",
    copySampleJsonBtn: "📋 Örnek JSON Kopyala",
    sampleJsonCopiedToast: "Örnek mekanik JSON panoya kopyalandı!",
    copyClipboardErrorToast: "Panoya kopyalanamadı.",
    filterAll: "Tümü",
    searchPlaceholder: "Mekanik ara...",
    searchAria: "Mekanik ara",
    showArchivedBtn: "Arşivlenenleri Göster ({count})",
    hideArchivedBtn: "Arşivlenenleri Gizle ({count})",
    loadingMechanicsTitle: "Mekanikler yükleniyor...",
    loadingMechanicsDesc: "Veriler Firebase Realtime Database ile senkronize ediliyor.",
    noMechanicsTitle: "Henüz mekanik yok",
    noMechanicsAdminDesc:
      "Yukarıdaki Admin araç çubuğundan bir Taslak oluşturun veya soru JSON dosyası yükleyin.",
    noMechanicsGuestDesc:
      "Taslak oluşturmak veya mekanik soru seti yüklemek için Admin girişi yapın.",
    noMatchingMechanicsTitle: "Eşleşen mekanik bulunamadı",
    noMatchingMechanicsDesc:
      "Arama metninizi, etiket filtrenizi veya arşiv görünümünü değiştirmeyi deneyin.",
    clearFiltersBtn: "Filtreleri Temizle",
    draftCardAria: "{title} (Taslak)",
    openCardAria: "{title} mekaniğini aç",
    draftGuestToast: "Bu mekanik henüz Taslak aşamasında (sorular bekleniyor).",
    draftNoDesc: "Henüz açıklama yok. Aktifleştirmek için soru JSON'u yükleyin.",
    activeNoDesc: "Açıklama girilmemiş.",
    draftBadge: "Taslak — Sorular Bekleniyor",
    allFinalizedBadge: "✅ Tümü Kesinleşti ({done}/{total})",
    finalizedProgressBadge: "{done}/{total} Kesinleşti",
    round2CountBadge: "⚡ {count} 2. Turda",
    conflictCountBadge: "⚠ {count} Çakışma",
    archivedBadge: "Arşivlendi",

    // Home Card Admin Actions & Confirm Modals
    cardUploadJsonBtn: "JSON Yükle",
    cardEditBtn: "Düzenle",
    cardDeleteBtn: "Sil",
    cardResetVotesBtn: "Oyları Sıfırla",
    cardClearQsBtn: "Soruları Temizle",
    cardArchiveBtn: "Arşivle",
    cardUnarchiveBtn: "Arşivden Çıkar",
    deleteDraftTitle: "Taslak Mekaniği Sil",
    deleteDraftMessage:
      "\"{title}\" ({id}) taslağı kalıcı olarak silinsin mi? Bu işlem geri alınamaz.",
    deleteMechanicTitle: "Mekaniği Sil",
    deleteMechanicMessage:
      "\"{title}\" ({id}) mekaniği tüm soruları, oyları ve kararlarıyla birlikte kalıcı olarak silinsin mi? Bu işlem geri alınamaz.",
    deletedMechanicToast: "\"{title}\" silindi",
    resetVotesTitle: "Tüm Oyları ve Kararları Sıfırla",
    resetVotesMessage:
      "\"{title}\" için tüm oylar, yorumlar ve kesinleşen kararlar temizlensin mi? {count} soru korunacaktır.",
    resetVotesConfirm: "Oyları Sıfırla",
    resetVotesToast: "\"{title}\" için oylar sıfırlandı",
    clearQsTitle: "Soruları Temizle ve Taslağa Döndür",
    clearQsMessage:
      "\"{title}\" mekaniğindeki tüm sorular, oylar, yorumlar ve kararlar kaldırılıp Taslak durumuna döndürülsün mü?",
    clearQsConfirm: "Soruları Temizle",
    clearedQsToast: "\"{title}\" Taslak durumuna döndürüldü",
    archivedMechanicToast: "\"{title}\" arşivlendi",
    restoredMechanicToast: "\"{title}\" arşivden çıkarıldı",
    archiveErrorToast: "Arşiv durumu güncellenemedi.",

    // Admin Modals (Create/Edit, Upload JSON, Manage Roles)
    confirmActionDefaultTitle: "İşlemi Onayla",
    actionFailedError: "İşlem başarısız oldu. Lütfen tekrar deneyin.",
    editMechanicModalTitle: "Mekanik Bilgilerini Düzenle",
    createDraftModalTitle: "Taslak Mekanik Oluştur",
    fieldTitleLabel: "Başlık *",
    fieldTitlePlaceholder: "örn. Zıplama ve Hava Kontrolü",
    fieldIdLabel: "ID Kısa Adı *",
    fieldIdPlaceholder: "ziplama-hava-kontrolu",
    fieldIdEditHint: "ID kısa adı oluşturulduktan sonra değiştirilemez.",
    fieldIdCreateHint:
      "Başlıktan otomatik üretilir. Yalnızca küçük harf, rakam ve tire kullanılabilir.",
    fieldDescLabel: "Açıklama",
    fieldDescPlaceholder: "Bu mekaniğin neleri kapsadığına dair kısa özet...",
    fieldIconLabel: "İkon",
    useIconAria: "{emoji} ikonunu kullan",
    fieldColorLabel: "Tema Rengi",
    pickColorAria: "Tema rengi seç",
    fieldTagsLabel: "Etiketler (virgülle ayrılmış)",
    fieldTagsPlaceholder: "Hareket, Çekirdek",
    fieldMinVotersLabel: "Min. Oy Sayısı",
    saveChangesBtn: "Değişiklikleri Kaydet",
    createDraftSubmitBtn: "Taslak Oluştur",
    savingBtn: "Kaydediliyor...",
    creatingBtn: "Oluşturuluyor...",
    errTitleRequired: "Başlık alanı zorunludur.",
    errIdRequired: "ID kısa adı en az bir harf veya rakam içermelidir.",
    errIdCollision: "'{id}' ID'sine sahip bir mekanik zaten var. Başka bir ID seçin.",
    errMinVotersInvalid: "Min. Oy Sayısı en az 1 olan bir tam sayı olmalıdır.",
    errSaveMechanicFailed: "Mekanik kaydedilemedi.",
    updatedMechanicToast: "\"{title}\" güncellendi",
    createdDraftToast: "\"{title}\" taslağı oluşturuldu!",

    uploadQuestionsModalTitle: "Soru JSON'u Yükle",
    uploadNewMechanicModalTitle: "Yeni Mekanik JSON'u Yükle",
    uploadIntoDraftSubtitle: "Taslağa soru yükleniyor: {title} ({id})",
    dropzoneAria: "JSON dosyası seçin veya sürükleyip bırakın",
    dropzoneTitle: "Bir .json dosyasını buraya sürükleyin veya tıklayıp seçin",
    dropzoneHint: "Veya ham JSON içeriğini aşağıdaki alana yapıştırın",
    dropzoneLoadedFile: "Yüklenen dosya: {name}",
    jsonPayloadLabel: "JSON İçeriği",
    saveMechanicBtn: "Mekaniği Kaydet",
    jsonFixFollowing: "Lütfen aşağıdaki sorunları düzeltin:",
    jsonPreviewId: "ID: {id}",
    jsonPreviewQuestions: "{count} soru",
    jsonSyntaxError: "Geçersiz JSON sözdizimi: {message}",
    jsonOverwriteBlocked:
      "'{id}' mekaniğinde zaten aktif sorular var. Önce o karttan 'Soruları Temizle' seçeneğini kullanın veya JSON içindeki ID değerini değiştirin.",
    jsonFileReadError: "Seçilen dosya okunamadı.",
    savedMechanicToast: "\"{title}\" kaydedildi ({count} soru)",
    saveMechanicFirebaseError: "Mekanik Firebase'e kaydedilemedi.",

    // Manage Roles Modal
    manageRolesModalTitle: "Takım Rollerini Yönet",
    manageRolesSubtitle: "Üst çubuktaki açılır listede görünecek takım rollerini düzenleyin.",
    newRolePlaceholder: "Yeni rol adı (örn. Teknik Sanatçı)",
    newRoleAria: "Yeni rol adı",
    addRoleBtn: "Rol Ekle",
    roleIndexAria: "Rol {index}",
    removeRoleAria: "{role} rolünü kaldır",
    resetDefaultsBtn: "Varsayılanlara Sıfırla",
    clearRoleClaimsBtn: "Rol Sahipliklerini Temizle",
    clearRoleClaimsTitle: "Tüm Rol Sahipliklerini Temizle",
    clearRoleClaimsMessage:
      "Tüm cihazlardaki aktif \"(Kullanımda)\" rol işaretlemeleri temizlensin mi? Mevcut oylar ve yorumlar etkilenmez.",
    clearRoleClaimsConfirm: "Sahiplikleri Temizle",
    clearRoleClaimsToast: "Tüm rol sahiplikleri temizlendi.",
    saveRolesBtn: "Rolleri Kaydet",
    errEnterRoleName: "Rol Ekle'ye tıklamadan önce bir rol adı girin.",
    errRoleExists: "\"{role}\" rolü zaten listede var.",
    errEmptyRoleAt: "{index}. sıradaki rol boş olamaz. Doldurun veya kaldırın.",
    errDuplicateRole: "Tekrarlanan rol adı: \"{role}\". Rol adları benzersiz olmalıdır.",
    errAtLeastOneRole: "En az bir rol gereklidir.",
    errSaveRolesFailed: "Roller kaydedilemedi.",
    rolesUpdatedToast: "Takım rolleri güncellendi!",

    // JSON Validator Errors
    valRootObject: "JSON kökü geçerli bir nesne ({ ... }) olmalıdır.",
    valDraftTitleRequired: "Mekaniğin boş olmayan bir 'title' alanı olmalıdır.",
    valTitleRequired: "Zorunlu ve boş olmayan 'title' metin alanı eksik.",
    valIdDeriveFailed:
      "Geçerli bir mekanik 'id' değeri üretilemedi. 'id' veya 'title' içinde harf/rakam kullanın.",
    valMinVotersInt: "'minVoters' 1 veya daha büyük bir tam sayı olmalıdır.",
    valQuestionsNonEmpty: "'questions' boş olmayan bir dizi olmalıdır.",
    valQuestionObject: "{index}. soru bir nesne olmalıdır.",
    valQuestionInvalidId: "{index}. sorunun 'id' değeri geçersiz.",
    valQuestionDupId: "{index}. soruda tekrarlanan soru id'si: '{id}'.",
    valQuestionMissingText: "{index}. soruda boş olmayan 'text' alanı eksik.",
    valQuestionMinOptions: "{index}. soruda en az 2 seçenekli 'options' dizisi bulunmalıdır.",
    valOptionObject: "{qIndex}. soru, {optIndex}. seçenek bir nesne olmalıdır.",
    valOptionInvalidId: "{qIndex}. soru, {optIndex}. seçeneğin 'id' değeri geçersiz.",
    valOptionDupId: "{qIndex}. soruda tekrarlanan seçenek id'si: '{id}'.",
    valOptionMissingText: "{qIndex}. soru, {optIndex}. seçenekte boş olmayan 'text' alanı eksik.",

    // Mechanic Detail View (Phases 3, 4 & 5)
    loadingMechanicTitle: "Mekanik yükleniyor...",
    loadingMechanicDesc: "Mekanik detayları Firebase Realtime Database'den alınıyor.",
    mechanicNotFoundTitle: "Mekanik Bulunamadı",
    mechanicNotFoundDesc: "Veritabanında bu ID ile eşleşen bir mekanik bulunamadı.",
    mechanicDraftDesc:
      "Bu mekanik bir Taslak (sorular bekleniyor). Oylamayı başlatmak için Ana Sayfa'dan soru JSON'u yükleyin.",
    statMinVoters: "Min. Oy: {count}",
    actionBarRound1Hint: "{count} soru şu an 1. Turda.",
    actionBarAllFinalizedHint: "Tüm sorular kesinleşti.",
    actionBarRound2Hint: "{count} soru 2. Tur Kesin Oylamada.",
    exportTddBtn: "📋 TDD İstemi",
    exportPdfBtn: "🖨 PDF Dışa Aktar",
    endRound1Btn: "1. Turu Bitir → Kesin Oylamaya Geç",
    bannerSelectRole: "Oy vermek veya yorum yapmak için üst çubuktan rolünüzü seçin.",
    bannerAllFinalized: "✅ Tüm {count} soru kesinleşti! TDD İstemi veya PDF olarak dışa aktarmaya hazır.",
    bannerConflictsDetected: "⚠ {count} soruda çakışma tespit edildi:",
    bannerAllAligned: "Tüm sorular şu an uyumlu!",

    // Question Statuses & Labels
    statusFinalized: "🔒 Kesinleşti",
    statusAligned: "Uyumlu",
    statusConflict: "Çakışma",
    statusOneVote: "1 Oy",
    statusNoVotes: "Oy Yok",
    statusRound2: "⚡ 2. Tur — Kesin Oy",
    moveToRound2Btn: "2. Tura Taşı →",
    movedToRound2Toast: "S{num} 2. Tur Kesin Oylamaya taşındı.",
    moveToRound2Error: "Soru 2. Tura taşınamadı.",
    unlockBtn: "🔓 Kilidi Aç",
    unlockTitle: "S{num} Kilidini Aç",
    unlockMessage:
      "S{num} tekrar 1. Tura açılsın mı? Daha fazla ekip üyesinin oy verebilmesi için mevcut 1. Tur oyları korunacaktır.",
    unlockConfirmBtn: "Kilidi Aç ve Yeniden Başlat",
    unlockedToast: "S{num} tekrar 1. Tura açıldı.",

    // Voting & Custom Option D
    selectRoleToVoteToast: "Oy vermek için üst çubuktan rolünüzü seçin.",
    selectRoleFirstToast: "Önce üst çubuktan rolünüzü seçin.",
    selectRoleToCommentToast: "Yorum yapmak için üst çubuktan rolünüzü seçin.",
    invalidRoleToast: "Seçili rol geçersiz.",
    saveVoteErrorToast: "Oy kaydedilemedi.",
    customPlaceholder: "Özel seçeneğinizi yazın...",
    customPlaceholderNoRole: "Özel seçenek yazmak için üst çubuktan rolünüzü seçin...",
    customAria: "{num}. soru için özel cevap",
    unsavedHint: "Kaydedilmedi",
    customClearedToast: "Özel cevap temizlendi.",
    customSavedToast: "Özel cevap kaydedildi!",
    customSaveErrorToast: "Özel cevap kaydedilemedi.",

    // Round 2 & Manual Lock
    round1SummaryLabel: "1. Tur oyları:",
    noneRecorded: "Kayıtlı oy yok",
    round2Hint:
      "2. Tur Kesin Oylama — Aşağıdan yalnızca TEK bir kesin seçenek seçin veya ortak kararı manuel olarak kilitleyin.",
    finalCustomPlaceholder: "Kesin özel seçeneğinizi yazın...",
    finalCustomAria: "{num}. soru için 2. Tur özel cevabı",
    saveFinalVoteBtn: "Kesin Oyu Kaydet",
    enterCustomFinalToast: "Kaydetmeden önce kesin özel cevabınızı yazın.",
    finalVoteSavedToast: "Kesin oy kaydedildi!",
    saveFinalVoteErrorToast: "Kesin oy kaydedilemedi.",
    manualLockToggle: "🔒 Kesin Kararı Onayla ve Kilitle",
    lockSelectAria: "{num}. soru için kilitlenecek kesin kararı seçin",
    lockCustomOptLabel: "Özel: \"{text}\"",
    lockCustomFinalOpt: "Özel kesin karar yaz...",
    lockCustomInputPlaceholder: "Özel kesin kararı yazın...",
    lockNotePlaceholder: "Opsiyonel not (örn. Discord'da kararlaştırıldı)",
    lockDecisionBtn: "Kararı Kilitle",
    chooseFinalAnswerToast: "Kilitlemek için bir kesin karar seçin.",
    enterCustomFinalTextToast: "Özel kesin karar metnini girin.",
    decisionLockedToast: "S{num} kararı {actor} tarafından kilitlendi!",
    lockDecisionErrorToast: "Karar kilitlenemedi.",

    // Auto-Finalize & End Round 1
    autoFinalizedRound1Toast: "S{num} otomatik kesinleşti ({count}/{count} uyumlu)!",
    autoFinalizedRound2Toast: "S{num} 2. Turda otomatik kesinleşti ({count}/{count} uyumlu)!",
    lockedByEndRound1: "1. Tur sonlandırıldı — {actor} ({count} uyumlu)",
    lockedByAutoRound1: "Otomatik kesinleşti ({count}/{total} uyumlu)",
    lockedByAutoRound2: "2. Turda otomatik kesinleşti ({count}/{total} uyumlu)",
    lockedByManual: "Kesinleştiren: {actor}",
    endRound1NoVotesToast:
      "Henüz oylanmış 1. Tur sorusu yok — 1. Turu bitirmeden önce en az bir oy kullanın.",
    endRound1Title: "1. Turu Bitir",
    endRound1PreviewFinalize: "{count} uyumlu soru otomatik kesinleşecek",
    endRound1PreviewRound2: "{count} çakışmalı soru 2. Tura taşınacak",
    endRound1PreviewStay: "{count} oylanmamış soru 1. Turda kalacak",
    endRound1ProceedSuffix: "{summary}. Devam edilsin mi?",
    endRound1ConfirmBtn: "1. Turu Bitir",
    endRound1ToastFinalized: "{count} kesinleşti",
    endRound1ToastRound2: "{count} 2. Tura taşındı",
    endRound1DoneToast: "1. Tur tamamlandı: {summary}.",

    // Finalized Card & Vote History
    notePrefix: "Not: {note}",
    showVoteHistoryBtn: "▸ Oylama Geçmişini Göster",
    hideVoteHistoryBtn: "▾ Oylama Geçmişini Gizle",
    round1VotesHeading: "1. Tur Oyları",
    round2VotesHeading: "2. Tur Kesin Oyları",
    noVotesRecorded: "Kayıtlı oy yok.",

    // Comments
    commentsToggleLabel: "💬 Yorumlar ({count})",
    commentsEmpty: "Henüz yorum yok. Aşağıdan tartışmayı başlatın.",
    commentPlaceholder: "Yorum yaz...",
    commentPlaceholderAsRole: "{role} olarak yorum yaz...",
    commentPlaceholderNoRole: "Yorum yapmak için üst çubuktan rolünüzü seçin...",
    commentAria: "{num}. soruya yorum yaz",
    postCommentBtn: "Gönder",
    deleteCommentAria: "Yorumu sil",
    postCommentErrorToast: "Yorum gönderilemedi.",
    deleteCommentErrorToast: "Yorum silinemedi.",
    timeJustNow: "az önce",
    timeMinutesAgo: "{n}dk önce",
    timeHoursAgo: "{n}sa önce",

    // Export Modal (UI chrome in TR; generated TDD Markdown stays EN)
    tddModalTitle: "TDD İstemi Önizleme ve Düzenleyici — {title}",
    tddTextareaAria: "Düzenlenebilir TDD İstemi Markdown",
    tddOptNotes: "Karar Notlarını Dahil Et",
    tddOptAllOptions: "Tüm Seçenekleri Dahil Et (A/B/C)",
    tddOptComments: "Yorumları Dahil Et",
    tddUndecidedWarn: "⚠ {count} soru hâlâ KARARSIZ",
    resetBtn: "Sıfırla",
    promptResetToast: "İstem oluşturulan şablona sıfırlandı.",
    downloadMdBtn: "⬇ .md İndir",
    downloadedFileToast: "{filename} indirildi",
    copyPromptBtn: "📋 İstemi Kopyala",
    tddCopiedToast: "TDD İstemi panoya kopyalandı!",

    // PDF Print Output (100% localized)
    pdfKicker: "Oyun Tasarım Belgesi — Karar Özeti",
    pdfTagsLabel: "Etiketler",
    pdfExportDateLabel: "Dışa Aktarım Tarihi",
    pdfStatusLabel: "Durum",
    pdfStatusValue: "{done} / {total} Kesinleşti",
    pdfUndecidedNotice: "Not: Aşağıdaki {count} soru hâlâ [KARARSIZ] olarak işaretlidir.",
    pdfDecisionLabel: "Resmi Karar",
    pdfNoteLabel: "Not",
    pdfUndecidedTag: "[KARARSIZ]",
    pdfStageRound2Conflict: "2. Tur — Çakışma",
    pdfStageRound2Final: "2. Tur — Kesin Oylama",
    pdfStageRound1Conflict: "1. Tur — Çakışma",
    pdfStageRound1Aligned: "1. Tur — Uyumlu",
    pdfStageRound1OneVote: "1. Tur — 1 Oy",
    pdfStageNoVotes: "Oy Yok",
    pdfUntitledMechanic: "Adsız Mekanik",
    qPrefix: "S",

    // Phase 7: QoL Pack (Backup, Last Activity, Status Filters, In-Place Question Editor)
    backupJsonBtn: "💾 Yedek İndir",
    backupDownloadedToast: "Veritabanı yedeği indirildi!",
    backupFailedToast: "Veritabanı yedeği indirilemedi.",
    lastActivityLabel: "Son aktivite: {time}",
    unvotedHomePill: "📝 {count} oy bekliyor",
    relTimeJustNow: "Az önce",
    relTimeMinutesAgo: "{n} dk önce",
    relTimeHoursAgo: "{n} sa önce",
    relTimeDaysAgo: "{n} gün önce",

    // Mechanic Status Filter Bar
    statusFilterAll: "Tümü ({count})",
    statusFilterUnvoted: "Oy Vermediklerim ({count})",
    statusFilterConflicts: "Çakışmalar ({count})",
    statusFilterRound2: "2. Tur ({count})",
    statusFilterFinalized: "Kesinleşenler ({count})",
    noFilteredQuestionsMsg: "Bu filtreye uyan soru yok.",

    // In-Place Question Editor Modal
    editQuestionsBtn: "✏️ Soruları Düzenle",
    editQuestionsModalTitle: "Soruları Düzenle — {title}",
    editQuestionsSubtitle:
      "Mevcut soruların metinlerini ve seçeneklerini diğer soruların oylarını silmeden düzenleyin.",
    addQuestionBtn: "+ Soru Ekle",
    addOptionBtn: "+ Seçenek Ekle",
    deleteQuestionBtn: "🗑 Sil",
    deleteQuestionAria: "{num}. soruyu sil",
    minOneQuestionToast:
      "En az 1 soru kalmalıdır. Tüm soruları kaldırmak için 'Soruları Temizle' kullanın.",
    deleteQuestionHasDataConfirm:
      "Bu soruyu silmek oylarını ve yorumlarını da kalıcı olarak silecek. Devam edilsin mi?",
    confirmDeleteInlineBtn: "Evet, Sil",
    questionTextFieldLabel: "Soru Metni *",
    questionTextFieldPlaceholder: "Soruyu buraya yazın...",
    questionTagFieldLabel: "Etiket (opsiyonel)",
    questionTagFieldPlaceholder: "örn. MİMARİ",
    questionDescFieldLabel: "Açıklama (opsiyonel)",
    questionDescFieldPlaceholder: "Kısa bağlam veya teknik açıklama...",
    questionOptionsLabel: "Seçenekler (en az 2)",
    optionTextPlaceholder: "Seçenek metni...",
    optionCustomCheckboxLabel: "Özel (yazılabilir)",
    removeOptionAria: "{letter} seçeneğini kaldır",
    removeOptionHasVotesWarn:
      "Bu seçenekte mevcut oylar var. Yine de kaldırılsın mı?",
    newQuestionDefaultOptA: "Seçenek A",
    newQuestionDefaultOptB: "Seçenek B",
    newQuestionDefaultOptC: "Seçenek C",
    newQuestionDefaultOptD: "Diğer (özel yazın):",
    errEditQuestionEmptyText: "{num}. sorunun metni boş olamaz.",
    errEditQuestionMinOpts: "{num}. soruda en az 2 seçenek olmalıdır.",
    errEditOptionEmptyText: "{qNum}. soru, {letter} seçeneğinin metni boş olamaz.",
    questionsUpdatedToast: "Sorular güncellendi!",
    questionsSaveError: "Sorular kaydedilemedi.",
    questionHasDataBadge: "Oy/yorum var",

    // Phase 8: Scale & Organization Pack
    viewModeGroupAria: "Görünüm modu",
    viewModeCards: "Kartlar",
    viewModeList: "Liste",
    viewModeCompact: "Kompakt",
    hideSettledLabel: "Eski tamamlananları gizle (≥7g)",
    hideSettledWithCount: "Eski tamamlananları gizle (≥7g) ({count})",
    groupByTagLabel: "Etikete göre grupla",
    groupByTagDisabledTitle: "Etikete göre gruplamak için 'Tümü' filtresini seçin",
    untaggedGroup: "Etiketsiz",
    settledBadge: "Eski (≥7g)",
    sortLabel: "Sırala:",
    sortAria: "Mekanikleri sırala",
    sortNewest: "Yeni Eklenenler",
    sortActivity: "Son Aktivite",
    sortAlpha: "İsim (A–Z)",
    sortConflicts: "Önce Çakışmalar",
    listDraftPill: "Taslak",
    compactDraftTooltip: "Taslak — Sorular bekleniyor",
    copyDiscordBtn: "📣 Discord Özeti",
    discordCopiedToast: "Discord özeti kopyalandı!",
    discordStatusAllFinalized: "✅ {done}/{total} Kesinleşti",
    discordStatusProgress: "{done}/{total} Kesinleşti",
    discordConflictsPart: "⚠ {count} Çakışma ({questions})",
    discordRound2Part: "⚡ {count} 2. Turda",
  },

  en: {
    // Common & Header
    appTitle: "GDD / TDD Decision Dashboard",
    loadingDashboard: "Loading dashboard...",
    roleSelectAria: "Select your role",
    rolePlaceholder: "-- Select your role --",
    roleInUseSuffix: "(In Use)",
    themeLightBtn: "☀ Light",
    themeDarkBtn: "🌙 Dark",
    themeSwitchToLight: "Switch to Light Mode",
    themeSwitchToDark: "Switch to Dark Mode",
    langToggleLabel: "🌐 EN",
    langToggleTitle: "Switch to Turkish (TR)",
    adminBtn: "🔒 Admin",
    adminDisabledTitle: "Configure Firebase in js/firebase-config.js to enable Admin login",
    adminBadge: "Admin",
    logoutBtn: "Logout",
    cancelBtn: "Cancel",
    saveBtn: "Save",
    confirmBtn: "Confirm",
    deleteBtn: "Delete",
    closeModalAria: "Close modal",
    workingLabel: "Working...",
    backToHome: "← Back to Home",
    customOptionLabel: "Custom",

    // Auth Modal & Toasts
    adminSignInTitle: "Admin Sign In",
    emailLabel: "Email",
    emailPlaceholder: "admin@studio.com",
    passwordLabel: "Password",
    passwordPlaceholder: "Enter password",
    signInBtn: "Sign In",
    signingInBtn: "Signing in...",
    authEnterBoth: "Please enter both email and password.",
    authInvalidCreds: "Invalid email or password.",
    authInvalidEmail: "Please enter a valid email address.",
    authTooMany: "Too many failed attempts. Please try again later.",
    authNetworkError: "Network error. Check your internet connection and try again.",
    authGenericError: "Unable to sign in. Please try again.",
    signedInAdminToast: "Signed in as Admin",
    signedOutAdminToast: "Signed out of Admin mode",
    signOutFailedToast: "Failed to sign out",

    // Role Selection & Collision Modal
    roleSetToast: "Role set to \"{role}\"",
    roleClearedToast: "Role cleared",
    roleCollisionTitle: "Role Already In Use",
    roleCollisionMsgWithSuggestion:
      "\"{role}\" appears to be in use on another browser/session. If you are a different teammate, you can pick the free \"{suggested}\" slot instead. If you are the same person on a new device, you can take over this slot.",
    roleCollisionMsgNoSuggestion:
      "\"{role}\" appears to be in use on another browser/session. If you are a different teammate, please choose an available role. If you are the same person, you can take over this slot.",
    useSuggestedRoleBtn: "Use \"{suggested}\"",
    takeOverRoleBtn: "Take Over Slot",
    defaultRolesSavedToast: "Default roles saved to Firebase!",
    defaultRolesSaveErrorToast: "Could not save default roles to Firebase.",

    // Home Dashboard
    firebaseConfigRequiredTitle: "Firebase configuration required",
    firebaseConfigRequiredBody:
      "Update js/firebase-config.js with your Firebase project credentials to load mechanics.",
    firebaseConnectingTitle: "Connecting to Firebase Realtime Database...",
    firebaseConnectingBody:
      "Live data will appear automatically as soon as the connection is established.",
    adminToolsLabel: "Admin Tools",
    createDraftBtn: "+ Create Draft",
    uploadJsonBtn: "⬆ Upload JSON",
    manageRolesBtn: "⚙ Manage Roles",
    copySampleJsonBtn: "📋 Copy Sample JSON",
    sampleJsonCopiedToast: "Sample mechanic JSON copied to clipboard!",
    copyClipboardErrorToast: "Could not copy to clipboard.",
    filterAll: "All",
    searchPlaceholder: "Search mechanics...",
    searchAria: "Search mechanics",
    showArchivedBtn: "Show Archived ({count})",
    hideArchivedBtn: "Hide Archived ({count})",
    loadingMechanicsTitle: "Loading mechanics...",
    loadingMechanicsDesc: "Syncing dashboard data from Firebase Realtime Database.",
    noMechanicsTitle: "No mechanics yet",
    noMechanicsAdminDesc:
      "Create a Draft mechanic or upload a questions JSON file using the Admin toolbar above.",
    noMechanicsGuestDesc:
      "Sign in as Admin to create drafts or upload mechanic question sets.",
    noMatchingMechanicsTitle: "No matching mechanics",
    noMatchingMechanicsDesc:
      "Try adjusting your search query, tag filter, or archived visibility.",
    clearFiltersBtn: "Clear Filters",
    draftCardAria: "{title} (Draft)",
    openCardAria: "Open {title}",
    draftGuestToast: "This mechanic is still a Draft (awaiting questions).",
    draftNoDesc: "No description yet. Upload a questions JSON file to activate.",
    activeNoDesc: "No description provided.",
    draftBadge: "Draft — Awaiting Questions",
    allFinalizedBadge: "✅ All Finalized ({done}/{total})",
    finalizedProgressBadge: "{done}/{total} Finalized",
    round2CountBadge: "⚡ {count} Round 2",
    conflictCountBadge: "⚠ {count} Conflict(s)",
    archivedBadge: "Archived",

    // Home Card Admin Actions & Confirm Modals
    cardUploadJsonBtn: "Upload JSON",
    cardEditBtn: "Edit",
    cardDeleteBtn: "Delete",
    cardResetVotesBtn: "Reset Votes",
    cardClearQsBtn: "Clear Qs",
    cardArchiveBtn: "Archive",
    cardUnarchiveBtn: "Unarchive",
    deleteDraftTitle: "Delete Draft Mechanic",
    deleteDraftMessage:
      "Permanently delete \"{title}\" ({id})? This action cannot be undone.",
    deleteMechanicTitle: "Delete Mechanic",
    deleteMechanicMessage:
      "Permanently delete \"{title}\" ({id}) along with all its questions, votes, and decisions? This cannot be undone.",
    deletedMechanicToast: "Deleted \"{title}\"",
    resetVotesTitle: "Reset All Votes & Decisions",
    resetVotesMessage:
      "Clear all votes, comments, and finalized decisions for \"{title}\"? The {count} question(s) will be kept intact.",
    resetVotesConfirm: "Reset Votes",
    resetVotesToast: "Reset votes for \"{title}\"",
    clearQsTitle: "Clear Questions & Return to Draft",
    clearQsMessage:
      "Remove all questions, votes, comments, and decisions from \"{title}\" and return it to Draft state?",
    clearQsConfirm: "Clear Questions",
    clearedQsToast: "\"{title}\" returned to Draft",
    archivedMechanicToast: "Archived \"{title}\"",
    restoredMechanicToast: "Restored \"{title}\"",
    archiveErrorToast: "Could not update archive status.",

    // Admin Modals (Create/Edit, Upload JSON, Manage Roles)
    confirmActionDefaultTitle: "Confirm Action",
    actionFailedError: "Action failed. Please try again.",
    editMechanicModalTitle: "Edit Mechanic Info",
    createDraftModalTitle: "Create Draft Mechanic",
    fieldTitleLabel: "Title *",
    fieldTitlePlaceholder: "e.g. Jump & Air Control",
    fieldIdLabel: "ID Slug *",
    fieldIdPlaceholder: "jump-air-control",
    fieldIdEditHint: "ID slug cannot be changed after creation.",
    fieldIdCreateHint:
      "Auto-generated from title. Lowercase letters, numbers, and hyphens only.",
    fieldDescLabel: "Description",
    fieldDescPlaceholder: "Short summary of what this mechanic covers...",
    fieldIconLabel: "Icon",
    useIconAria: "Use icon {emoji}",
    fieldColorLabel: "Theme Color",
    pickColorAria: "Pick theme color",
    fieldTagsLabel: "Tags (comma-separated)",
    fieldTagsPlaceholder: "Movement, Core",
    fieldMinVotersLabel: "Min Voters",
    saveChangesBtn: "Save Changes",
    createDraftSubmitBtn: "Create Draft",
    savingBtn: "Saving...",
    creatingBtn: "Creating...",
    errTitleRequired: "Title is required.",
    errIdRequired: "ID slug must contain at least one letter or number.",
    errIdCollision: "A mechanic with ID '{id}' already exists. Choose another ID.",
    errMinVotersInvalid: "Min Voters must be an integer of at least 1.",
    errSaveMechanicFailed: "Failed to save mechanic.",
    updatedMechanicToast: "Updated \"{title}\"",
    createdDraftToast: "Draft \"{title}\" created!",

    uploadQuestionsModalTitle: "Upload Questions JSON",
    uploadNewMechanicModalTitle: "Upload New Mechanic JSON",
    uploadIntoDraftSubtitle: "Uploading questions into Draft: {title} ({id})",
    dropzoneAria: "Choose or drop a JSON file",
    dropzoneTitle: "Drop a .json file here, or click to browse",
    dropzoneHint: "Or paste raw JSON into the editor below",
    dropzoneLoadedFile: "Loaded file: {name}",
    jsonPayloadLabel: "JSON Payload",
    saveMechanicBtn: "Save Mechanic",
    jsonFixFollowing: "Please fix the following issues:",
    jsonPreviewId: "ID: {id}",
    jsonPreviewQuestions: "{count} question(s)",
    jsonSyntaxError: "Invalid JSON syntax: {message}",
    jsonOverwriteBlocked:
      "Mechanic '{id}' already has active questions. Use 'Clear Questions' on that card first, or change the ID in your JSON.",
    jsonFileReadError: "Could not read the selected file.",
    savedMechanicToast: "Saved \"{title}\" ({count} question(s))",
    saveMechanicFirebaseError: "Failed to save mechanic to Firebase.",

    // Manage Roles Modal
    manageRolesModalTitle: "Manage Team Roles",
    manageRolesSubtitle: "Customize the roles shown in the header dropdown for your team.",
    newRolePlaceholder: "New role name (e.g. Technical Artist)",
    newRoleAria: "New role name",
    addRoleBtn: "Add Role",
    roleIndexAria: "Role {index}",
    removeRoleAria: "Remove role {role}",
    resetDefaultsBtn: "Reset Defaults",
    clearRoleClaimsBtn: "Clear Role Claims",
    clearRoleClaimsTitle: "Clear All Role Claims",
    clearRoleClaimsMessage:
      "Clear all active \"(In Use)\" role slot markers across devices? Existing votes and comments will not be affected.",
    clearRoleClaimsConfirm: "Clear Claims",
    clearRoleClaimsToast: "All role claims cleared.",
    saveRolesBtn: "Save Roles",
    errEnterRoleName: "Enter a role name before clicking Add Role.",
    errRoleExists: "Role \"{role}\" already exists.",
    errEmptyRoleAt: "Role #{index} cannot be empty. Fill it in or remove it.",
    errDuplicateRole: "Duplicate role name: \"{role}\". Role names must be unique.",
    errAtLeastOneRole: "At least one role is required.",
    errSaveRolesFailed: "Failed to save roles.",
    rolesUpdatedToast: "Team roles updated!",

    // JSON Validator Errors
    valRootObject: "JSON root must be a valid object ({ ... }).",
    valDraftTitleRequired: "Mechanic must have a non-empty 'title'.",
    valTitleRequired: "Missing required non-empty string field 'title'.",
    valIdDeriveFailed:
      "Could not derive a valid mechanic 'id'. Provide alphanumeric characters in 'id' or 'title'.",
    valMinVotersInt: "'minVoters' must be an integer greater than or equal to 1.",
    valQuestionsNonEmpty: "'questions' must be a non-empty array.",
    valQuestionObject: "Question #{index} must be an object.",
    valQuestionInvalidId: "Question #{index} has an invalid 'id'.",
    valQuestionDupId: "Duplicate question id '{id}' at Question #{index}.",
    valQuestionMissingText: "Question #{index} is missing a non-empty 'text' field.",
    valQuestionMinOptions: "Question #{index} must include an 'options' array with at least 2 options.",
    valOptionObject: "Question #{qIndex}, Option #{optIndex} must be an object.",
    valOptionInvalidId: "Question #{qIndex}, Option #{optIndex} has an invalid 'id'.",
    valOptionDupId: "Duplicate option id '{id}' in Question #{qIndex}.",
    valOptionMissingText: "Question #{qIndex}, Option #{optIndex} is missing a non-empty 'text' field.",

    // Mechanic Detail View (Phases 3, 4 & 5)
    loadingMechanicTitle: "Loading mechanic...",
    loadingMechanicDesc: "Fetching mechanic details from Firebase Realtime Database.",
    mechanicNotFoundTitle: "Mechanic Not Found",
    mechanicNotFoundDesc: "No mechanic matching this ID exists in the database.",
    mechanicDraftDesc:
      "This mechanic is a Draft (awaiting questions). Upload a questions JSON from the Home Dashboard to start voting.",
    statMinVoters: "Min Voters: {count}",
    actionBarRound1Hint: "{count} question(s) currently in Round 1.",
    actionBarAllFinalizedHint: "All questions finalized.",
    actionBarRound2Hint: "{count} question(s) in Round 2 Final Vote.",
    exportTddBtn: "📋 TDD Prompt",
    exportPdfBtn: "🖨 Export PDF",
    endRound1Btn: "End Round 1 → Start Final Round",
    bannerSelectRole: "Select your Role in the top bar to vote or comment.",
    bannerAllFinalized: "✅ All {count} questions finalized! Ready to export as TDD Prompt or PDF.",
    bannerConflictsDetected: "⚠ Conflicts detected on {count} question(s):",
    bannerAllAligned: "All questions are currently aligned!",

    // Question Statuses & Labels
    statusFinalized: "🔒 Finalized",
    statusAligned: "Aligned",
    statusConflict: "Conflict",
    statusOneVote: "1 Vote",
    statusNoVotes: "No Votes",
    statusRound2: "⚡ Round 2 — Final Vote",
    moveToRound2Btn: "Move to Round 2 →",
    movedToRound2Toast: "Q{num} moved to Round 2 Final Vote.",
    moveToRound2Error: "Could not move question to Round 2.",
    unlockBtn: "🔓 Unlock / Reopen",
    unlockTitle: "Unlock Q{num}",
    unlockMessage:
      "Reopen Q{num} to Round 1? Existing Round 1 votes will be preserved so more teammates can vote.",
    unlockConfirmBtn: "Unlock & Reopen",
    unlockedToast: "Q{num} reopened to Round 1.",

    // Voting & Custom Option D
    selectRoleToVoteToast: "Select your Role in the top bar to vote.",
    selectRoleFirstToast: "Select your Role in the top bar first.",
    selectRoleToCommentToast: "Select your Role in the top bar to comment.",
    invalidRoleToast: "Selected role is invalid.",
    saveVoteErrorToast: "Could not save vote.",
    customPlaceholder: "Write your custom option...",
    customPlaceholderNoRole: "Select your role in the top bar to write a custom option...",
    customAria: "Custom answer for Question {num}",
    unsavedHint: "Unsaved",
    customClearedToast: "Custom answer cleared.",
    customSavedToast: "Custom answer saved!",
    customSaveErrorToast: "Could not save custom answer.",

    // Round 2 & Manual Lock
    round1SummaryLabel: "Round 1 votes:",
    noneRecorded: "None recorded",
    round2Hint:
      "Round 2 Final Vote — Choose strictly ONE final option below, or manually lock a consensus decision.",
    finalCustomPlaceholder: "Write your final custom option...",
    finalCustomAria: "Round 2 custom answer for Question {num}",
    saveFinalVoteBtn: "Save Final Vote",
    enterCustomFinalToast: "Enter your custom final answer before saving.",
    finalVoteSavedToast: "Final vote saved!",
    saveFinalVoteErrorToast: "Could not save final vote.",
    manualLockToggle: "🔒 Confirm & Lock Final Answer",
    lockSelectAria: "Select final answer to lock for Question {num}",
    lockCustomOptLabel: "Custom: \"{text}\"",
    lockCustomFinalOpt: "Custom final answer...",
    lockCustomInputPlaceholder: "Enter custom final answer...",
    lockNotePlaceholder: "Optional rationale (e.g. Agreed in Discord)",
    lockDecisionBtn: "Lock Decision",
    chooseFinalAnswerToast: "Choose a final answer to lock.",
    enterCustomFinalTextToast: "Enter the custom final answer text.",
    decisionLockedToast: "Q{num} decision locked by {actor}!",
    lockDecisionErrorToast: "Could not lock decision.",

    // Auto-Finalize & End Round 1
    autoFinalizedRound1Toast: "Q{num} auto-finalized ({count}/{count} aligned)!",
    autoFinalizedRound2Toast: "Q{num} auto-finalized in Round 2 ({count}/{count} aligned)!",
    lockedByEndRound1: "End Round 1 by {actor} ({count} aligned)",
    lockedByAutoRound1: "Auto-finalized ({count}/{total} aligned)",
    lockedByAutoRound2: "Auto-finalized in Round 2 ({count}/{total} aligned)",
    lockedByManual: "Finalized by {actor}",
    endRound1NoVotesToast:
      "No voted Round 1 questions yet — cast at least one vote before ending Round 1.",
    endRound1Title: "End Round 1",
    endRound1PreviewFinalize: "{count} aligned question(s) will auto-finalize",
    endRound1PreviewRound2: "{count} conflicted question(s) will move to Round 2",
    endRound1PreviewStay: "{count} unanswered question(s) will stay in Round 1",
    endRound1ProceedSuffix: "{summary}. Proceed?",
    endRound1ConfirmBtn: "End Round 1",
    endRound1ToastFinalized: "{count} finalized",
    endRound1ToastRound2: "{count} moved to Round 2",
    endRound1DoneToast: "Round 1 ended: {summary}.",

    // Finalized Card & Vote History
    notePrefix: "Note: {note}",
    showVoteHistoryBtn: "▸ View Vote History",
    hideVoteHistoryBtn: "▾ Hide Vote History",
    round1VotesHeading: "Round 1 Votes",
    round2VotesHeading: "Round 2 Final Votes",
    noVotesRecorded: "No votes recorded.",

    // Comments
    commentsToggleLabel: "💬 Comments ({count})",
    commentsEmpty: "No comments yet. Start the discussion below.",
    commentPlaceholder: "Add a comment...",
    commentPlaceholderAsRole: "Comment as {role}...",
    commentPlaceholderNoRole: "Select your role in the top bar to comment...",
    commentAria: "Comment on Question {num}",
    postCommentBtn: "Post",
    deleteCommentAria: "Delete comment",
    postCommentErrorToast: "Could not post comment.",
    deleteCommentErrorToast: "Could not delete comment.",
    timeJustNow: "just now",
    timeMinutesAgo: "{n}m ago",
    timeHoursAgo: "{n}h ago",

    // Export Modal
    tddModalTitle: "TDD Prompt Preview & Editor — {title}",
    tddTextareaAria: "Editable TDD Prompt Markdown",
    tddOptNotes: "Include Decision Notes",
    tddOptAllOptions: "Include All Options (A/B/C)",
    tddOptComments: "Include Comments",
    tddUndecidedWarn: "⚠ {count} question(s) still UNDECIDED",
    resetBtn: "Reset",
    promptResetToast: "Prompt reset to generated template.",
    downloadMdBtn: "⬇ Download .md",
    downloadedFileToast: "Downloaded {filename}",
    copyPromptBtn: "📋 Copy Prompt",
    tddCopiedToast: "TDD Prompt copied to clipboard!",

    // PDF Print Output
    pdfKicker: "Game Design Document — Decision Specification",
    pdfTagsLabel: "Tags",
    pdfExportDateLabel: "Export Date",
    pdfStatusLabel: "Status",
    pdfStatusValue: "{done} / {total} Finalized",
    pdfUndecidedNotice: "Note: {count} question(s) below are still marked [UNDECIDED].",
    pdfDecisionLabel: "Decision",
    pdfNoteLabel: "Note",
    pdfUndecidedTag: "[UNDECIDED]",
    pdfStageRound2Conflict: "Round 2 — Conflict",
    pdfStageRound2Final: "Round 2 — Final Vote",
    pdfStageRound1Conflict: "Round 1 — Conflict",
    pdfStageRound1Aligned: "Round 1 — Aligned",
    pdfStageRound1OneVote: "Round 1 — 1 Vote",
    pdfStageNoVotes: "No Votes",
    pdfUntitledMechanic: "Untitled Mechanic",
    qPrefix: "Q",

    // Phase 7: QoL Pack (Backup, Last Activity, Status Filters, In-Place Question Editor)
    backupJsonBtn: "💾 Backup JSON",
    backupDownloadedToast: "Database backup downloaded!",
    backupFailedToast: "Could not download database backup.",
    lastActivityLabel: "Last activity: {time}",
    unvotedHomePill: "📝 {count} unvoted",
    relTimeJustNow: "Just now",
    relTimeMinutesAgo: "{n}m ago",
    relTimeHoursAgo: "{n}h ago",
    relTimeDaysAgo: "{n}d ago",

    // Mechanic Status Filter Bar
    statusFilterAll: "All ({count})",
    statusFilterUnvoted: "Unvoted by Me ({count})",
    statusFilterConflicts: "Conflicts ({count})",
    statusFilterRound2: "Round 2 ({count})",
    statusFilterFinalized: "Finalized ({count})",
    noFilteredQuestionsMsg: "No questions match this filter.",

    // In-Place Question Editor Modal
    editQuestionsBtn: "✏️ Edit Questions",
    editQuestionsModalTitle: "Edit Questions — {title}",
    editQuestionsSubtitle:
      "Edit question wording, tags, and options without wiping votes on untouched questions.",
    addQuestionBtn: "+ Add Question",
    addOptionBtn: "+ Add Option",
    deleteQuestionBtn: "🗑 Delete",
    deleteQuestionAria: "Delete question {num}",
    minOneQuestionToast:
      "At least 1 question must remain. Use 'Clear Questions' on the Home card to remove all.",
    deleteQuestionHasDataConfirm:
      "Deleting this question will permanently remove its votes and comments. Continue?",
    confirmDeleteInlineBtn: "Yes, Delete",
    questionTextFieldLabel: "Question Text *",
    questionTextFieldPlaceholder: "Enter question text...",
    questionTagFieldLabel: "Tag (optional)",
    questionTagFieldPlaceholder: "e.g. ARCHITECTURE",
    questionDescFieldLabel: "Description (optional)",
    questionDescFieldPlaceholder: "Short context or technical note...",
    questionOptionsLabel: "Options (at least 2)",
    optionTextPlaceholder: "Option text...",
    optionCustomCheckboxLabel: "Custom (writable)",
    removeOptionAria: "Remove option {letter}",
    removeOptionHasVotesWarn:
      "This option already has votes. Remove it anyway?",
    newQuestionDefaultOptA: "Option A",
    newQuestionDefaultOptB: "Option B",
    newQuestionDefaultOptC: "Option C",
    newQuestionDefaultOptD: "Other (write custom):",
    errEditQuestionEmptyText: "Question #{num} text cannot be empty.",
    errEditQuestionMinOpts: "Question #{num} must have at least 2 options.",
    errEditOptionEmptyText: "Question #{qNum}, Option {letter} text cannot be empty.",
    questionsUpdatedToast: "Questions updated!",
    questionsSaveError: "Could not save questions.",
    questionHasDataBadge: "Has votes/comments",

    // Phase 8: Scale & Organization Pack
    viewModeGroupAria: "View mode",
    viewModeCards: "Cards",
    viewModeList: "List",
    viewModeCompact: "Compact",
    hideSettledLabel: "Hide settled (≥7d)",
    hideSettledWithCount: "Hide settled (≥7d) ({count})",
    groupByTagLabel: "Group by tag",
    groupByTagDisabledTitle: "Select 'All' tag filter to group by tag",
    untaggedGroup: "Untagged",
    settledBadge: "Settled (≥7d)",
    sortLabel: "Sort:",
    sortAria: "Sort mechanics",
    sortNewest: "Newest",
    sortActivity: "Last Activity",
    sortAlpha: "Name (A–Z)",
    sortConflicts: "Conflicts First",
    listDraftPill: "Draft",
    compactDraftTooltip: "Draft — Awaiting questions",
    copyDiscordBtn: "📣 Discord Update",
    discordCopiedToast: "Discord update copied!",
    discordStatusAllFinalized: "✅ {done}/{total} Finalized",
    discordStatusProgress: "{done}/{total} Finalized",
    discordConflictsPart: "⚠ {count} Conflict(s) ({questions})",
    discordRound2Part: "⚡ {count} in Round 2",
  },
};

/**
 * Looks up a localized string for the active language (state.lang),
 * falling back to English, and interpolates {paramName} placeholders.
 */
export function t(key, params = {}) {
  const lang = state.lang === "en" ? "en" : "tr";
  const template =
    translations[lang]?.[key] ?? translations.en?.[key] ?? key;

  if (!params || typeof params !== "object") {
    return template;
  }

  return String(template).replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => {
    if (Object.prototype.hasOwnProperty.call(params, name)) {
      return String(params[name] ?? "");
    }
    return match;
  });
}

/**
 * Formats a decision's attribution text in the currently active language.
 * 1. Checks structured fields (autoReason, actor, alignedCount, mode).
 * 2. Parses legacy English lockedBy strings already saved in Firebase.
 * 3. Falls back safely to decision.lockedBy || "".
 */
export function formatDecisionAttribution(decision) {
  if (!decision || typeof decision !== "object") {
    return "";
  }

  // 1. Structured metadata fields
  if (decision.autoReason === "endRound1" && decision.alignedCount) {
    return t("lockedByEndRound1", {
      actor: decision.actor || decision.lockedBy || "",
      count: decision.alignedCount,
    });
  }
  if (decision.autoReason === "round2" && decision.alignedCount) {
    return t("lockedByAutoRound2", {
      count: decision.alignedCount,
      total: decision.alignedCount,
    });
  }
  if (decision.autoReason === "round1" && decision.alignedCount) {
    return t("lockedByAutoRound1", {
      count: decision.alignedCount,
      total: decision.alignedCount,
    });
  }

  // 2. Parse legacy English lockedBy strings already stored in Firebase
  const rawLockedBy =
    typeof decision.lockedBy === "string" ? decision.lockedBy.trim() : "";

  if (rawLockedBy) {
    const endR1Match = rawLockedBy.match(
      /^End Round 1 by (.+?) \((\d+) aligned\)$/i
    );
    if (endR1Match) {
      return t("lockedByEndRound1", {
        actor: endR1Match[1],
        count: endR1Match[2],
      });
    }

    const autoR2Match = rawLockedBy.match(
      /^Auto-finalized in Round 2 \((\d+)\/(\d+) aligned\)$/i
    );
    if (autoR2Match) {
      return t("lockedByAutoRound2", {
        count: autoR2Match[1],
        total: autoR2Match[2],
      });
    }

    const autoR1Match = rawLockedBy.match(
      /^Auto-finalized \((\d+)\/(\d+) aligned\)$/i
    );
    if (autoR1Match) {
      return t("lockedByAutoRound1", {
        count: autoR1Match[1],
        total: autoR1Match[2],
      });
    }

    const finalizedByMatch = rawLockedBy.match(/^Finalized by (.+)$/i);
    if (finalizedByMatch) {
      return t("lockedByManual", { actor: finalizedByMatch[1] });
    }
  }

  if (decision.mode === "manual") {
    const manualActor = decision.actor || rawLockedBy;
    if (manualActor) {
      return t("lockedByManual", { actor: manualActor });
    }
  }

  // 3. Safe fallback
  return rawLockedBy;
}

/**
 * Formats a Unix millisecond timestamp as localized relative time (TR / EN).
 */
export function formatRelativeTime(timestamp) {
  const ts = Number(timestamp);
  if (!ts || !Number.isFinite(ts)) {
    return "";
  }

  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) {
    return t("relTimeJustNow");
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return t("relTimeMinutesAgo", { n: diffMin });
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return t("relTimeHoursAgo", { n: diffHours });
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) {
    return t("relTimeDaysAgo", { n: diffDays });
  }
  try {
    const locale = state.lang === "en" ? "en-US" : "tr-TR";
    return new Date(ts).toLocaleDateString(locale, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}
