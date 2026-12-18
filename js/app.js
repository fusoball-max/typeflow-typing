/**
 * TypeFlow 主應用程式（第一階段升級完整版）
 * 整合：開考前輸入法檢測、漏字自動對齊、防貼上/防語音作弊、
 *       拼音指法引導、英文單字防腰斬、等第與成績單圖片匯出、三維排行榜
 */
(function () {
  const Texts = window.TypeFlowTexts;
  const ImeData = window.TypeFlowImeData;
  const Engine = window.TypeFlowEngine;
  const Storage = window.TypeFlowStorage;
  const Keyboard = window.TypeFlowKeyboard;
  const Mindmap = window.TypeFlowMindmap;

  const WARMUP_WORDS = {
    'zh-TW': '學習',
    'zh-CN': '学习',
    en: 'hello',
  };

  const DEFAULT_SCHOOL_CLASSES = [
    'P1A', 'P1B', 'P1C',
    'P2A', 'P2B', 'P2C',
    'P3A', 'P3B', 'P3C',
    'P4A', 'P4B', 'P4C',
    'P5A', 'P5B', 'P5C',
    'P6A', 'P6B', 'P6C',
  ];

  // ======================== 狀態管理 ========================
  const state = {
    view: 'practice',
    lang: 'zh-TW',
    category: 'poems',
    mode: 'time',
    duration: 60,
    passage: null,
    targetText: '',
    committedText: '',
    charSpans: [], // 每個字元的 <span> 索引，確保英文單字包覆後仍可 O(1) 存取
    isComposing: false,
    composingText: '',
    started: false,
    finished: false,
    startTime: 0,
    elapsedSeconds: 0,
    timerId: null,
    speedSamples: [],
    lastSampleSec: 0,
    maxCombo: 0,
    warmupPassed: { 'zh-TW': false, 'zh-CN': false, en: false },
    antiCheat: Engine.createAntiCheatMonitor(),
    toastTimer: null,
    lastCertPayload: null,
    leaderboardLang: 'zh-TW',
    leaderboardBoard: 'speed',
    pickerCollapsed: false,
    activeAssignment: null, // { assignment, studentName, studentNo, attemptsUsed }
    activeMindmapTask: null, // { task, studentName, studentNo, className, submission }
    teacherAssignmentsCache: [],
    teacherMindmapTasksCache: [],
    teacherStudentsCache: [],
    teacherSelectedClass: 'all',
    teacherSubTab: 'assignments',
    detailMindmapTaskId: null,
    gradingSubmissionId: null,
    gradingSelectedGrade: '',
    adminUsersCache: [],
    adminFilteredUsers: [],
    adminSelectedUserIds: new Set(),
    pickClassesTargetUserId: null,
    pickClassesSelected: new Set(),
    resetPwdTargetUserId: null,
    detailAssignmentId: null,
    prefs: Storage.getPrefs(),
  };

  // ======================== DOM 參照 ========================
  const dom = {
    bootSplash: document.getElementById('bootSplash'),
    authGateScreen: document.getElementById('authGateScreen'),
    gateHeadingTitle: document.getElementById('gateHeadingTitle'),
    gateHeadingSub: document.getElementById('gateHeadingSub'),
    gateCloudError: document.getElementById('gateCloudError'),
    gateCloudAuthBox: document.getElementById('gateCloudAuthBox'),
    gateAuthForm: document.getElementById('gateAuthForm'),
    gateEmailInput: document.getElementById('gateEmailInput'),
    gatePasswordInput: document.getElementById('gatePasswordInput'),
    gateAuthMessage: document.getElementById('gateAuthMessage'),
    gateAuthSubmitBtn: document.getElementById('gateAuthSubmitBtn'),
    guestPracticeBtn: document.getElementById('guestPracticeBtn'),
    guestClassroomBtn: document.getElementById('guestClassroomBtn'),
    gateOfflineDemoBox: document.getElementById('gateOfflineDemoBox'),

    appShell: document.getElementById('appShell'),
    navTabs: document.querySelectorAll('.nav-tab'),
    navTeacherTab: document.getElementById('navTeacherTab'),
    navAdminTab: document.getElementById('navAdminTab'),
    views: {
      practice: document.getElementById('view-practice'),
      classroom: document.getElementById('view-classroom'),
      mindmap: document.getElementById('view-mindmap'),
      history: document.getElementById('view-history'),
      leaderboard: document.getElementById('view-leaderboard'),
      teacher: document.getElementById('view-teacher'),
      admin: document.getElementById('view-admin'),
    },
    brandHome: document.getElementById('brandHome'),
    fontDownBtn: document.getElementById('fontDownBtn'),
    fontUpBtn: document.getElementById('fontUpBtn'),
    warmupToggleBtn: document.getElementById('warmupToggleBtn'),
    soundToggleBtn: document.getElementById('soundToggleBtn'),
    soundIcon: document.getElementById('soundIcon'),
    keyboardToggleBtn: document.getElementById('keyboardToggleBtn'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    themeIcon: document.getElementById('themeIcon'),
    authOpenBtn: document.getElementById('authOpenBtn'),
    topbarLogoutBtn: document.getElementById('topbarLogoutBtn'),
    backendStatusDot: document.getElementById('backendStatusDot'),
    topbarRoleBadge: document.getElementById('topbarRoleBadge'),
    accountLabel: document.getElementById('accountLabel'),

    activeAssignmentBanner: document.getElementById('activeAssignmentBanner'),
    bannerCodeTag: document.getElementById('bannerCodeTag'),
    bannerAssignmentTitle: document.getElementById('bannerAssignmentTitle'),
    bannerStudentMeta: document.getElementById('bannerStudentMeta'),
    exitAssignmentBtn: document.getElementById('exitAssignmentBtn'),
    practiceControlBar: document.getElementById('practiceControlBar'),

    langSelector: document.getElementById('langSelector'),
    categorySelector: document.getElementById('categorySelector'),
    modeSelector: document.getElementById('modeSelector'),
    customDurationWrap: document.getElementById('customDurationWrap'),
    customPracticeSecInput: document.getElementById('customPracticeSecInput'),
    assistControlGroup: document.getElementById('assistControlGroup'),
    assistSelector: document.getElementById('assistSelector'),

    passagePickerPanel: document.getElementById('passagePickerPanel'),
    pickerPanelTitle: document.getElementById('pickerPanelTitle'),
    pickerCollapseBtn: document.getElementById('pickerCollapseBtn'),
    passagePickerGrid: document.getElementById('passagePickerGrid'),

    speedUnitLabel: document.getElementById('speedUnitLabel'),
    liveSpeed: document.getElementById('liveSpeed'),
    liveSecondarySpeed: document.getElementById('liveSecondarySpeed'),
    liveAccuracy: document.getElementById('liveAccuracy'),
    liveCharsSummary: document.getElementById('liveCharsSummary'),
    timerTitle: document.getElementById('timerTitle'),
    liveTimer: document.getElementById('liveTimer'),
    liveProgressText: document.getElementById('liveProgressText'),
    liveErrors: document.getElementById('liveErrors'),
    imeStatusText: document.getElementById('imeStatusText'),

    typingCard: document.getElementById('typingCard'),
    progressBar: document.getElementById('progressBar'),
    passageBadge: document.getElementById('passageBadge'),
    passageTitle: document.getElementById('passageTitle'),
    comboPill: document.getElementById('comboPill'),
    togglePickerBtn: document.getElementById('togglePickerBtn'),
    customTextBtn: document.getElementById('customTextBtn'),
    nextPassageBtn: document.getElementById('nextPassageBtn'),
    restartBtn: document.getElementById('restartBtn'),

    antiCheatToast: document.getElementById('antiCheatToast'),
    guideBar: document.getElementById('guideBar'),
    guideCharBox: document.getElementById('guideCharBox'),
    guideChips: document.getElementById('guideChips'),
    guideInstruction: document.getElementById('guideInstruction'),

    typingStage: document.getElementById('typingStage'),
    imeInput: document.getElementById('imeInput'),
    imeBubble: document.getElementById('imeBubble'),
    textViewport: document.getElementById('textViewport'),
    textDisplay: document.getElementById('textDisplay'),
    warmupOverlay: document.getElementById('warmupOverlay'),
    warmupPrompt: document.getElementById('warmupPrompt'),
    warmupTargetWord: document.getElementById('warmupTargetWord'),
    warmupInput: document.getElementById('warmupInput'),
    skipWarmupBtn: document.getElementById('skipWarmupBtn'),
    warmupFeedback: document.getElementById('warmupFeedback'),
    focusOverlay: document.getElementById('focusOverlay'),

    keyboardPanel: document.getElementById('keyboardPanel'),
    keyboardTitle: document.getElementById('keyboardTitle'),
    virtualKeyboard: document.getElementById('virtualKeyboard'),

    // Result Modal
    resultModal: document.getElementById('resultModal'),
    resultBadge: document.getElementById('resultBadge'),
    resultGradeMedal: document.getElementById('resultGradeMedal'),
    resultGradeNote: document.getElementById('resultGradeNote'),
    resultMainLabel: document.getElementById('resultMainLabel'),
    resultMainSpeed: document.getElementById('resultMainSpeed'),
    resultSubSpeed: document.getElementById('resultSubSpeed'),
    resultAccuracy: document.getElementById('resultAccuracy'),
    resultCharBreakdown: document.getElementById('resultCharBreakdown'),
    resultTime: document.getElementById('resultTime'),
    resultModeInfo: document.getElementById('resultModeInfo'),
    resultChart: document.getElementById('resultChart'),
    weakCharsBox: document.getElementById('weakCharsBox'),
    resultAntiCheat: document.getElementById('resultAntiCheat'),
    certNameInput: document.getElementById('certNameInput'),
    downloadCertBtn: document.getElementById('downloadCertBtn'),
    closeResultModal: document.getElementById('closeResultModal'),
    resultRetryBtn: document.getElementById('resultRetryBtn'),
    resultNextBtn: document.getElementById('resultNextBtn'),

    // Custom Text Modal
    customTextModal: document.getElementById('customTextModal'),
    customTextForm: document.getElementById('customTextForm'),
    customTitleInput: document.getElementById('customTitleInput'),
    customTxtFile: document.getElementById('customTxtFile'),
    customContentInput: document.getElementById('customContentInput'),
    closeCustomModal: document.getElementById('closeCustomModal'),
    cancelCustomModal: document.getElementById('cancelCustomModal'),

    // Profile Modal
    authModal: document.getElementById('authModal'),
    closeAuthModal: document.getElementById('closeAuthModal'),
    profileRoleBadge: document.getElementById('profileRoleBadge'),
    loggedInEmail: document.getElementById('loggedInEmail'),
    profileUpdateForm: document.getElementById('profileUpdateForm'),
    profileDisplayNameInput: document.getElementById('profileDisplayNameInput'),
    profileStudentMetaRow: document.getElementById('profileStudentMetaRow'),
    profileClassInput: document.getElementById('profileClassInput'),
    profileStudentNoInput: document.getElementById('profileStudentNoInput'),
    profileUpdateMessage: document.getElementById('profileUpdateMessage'),
    logoutBtn: document.getElementById('logoutBtn'),
    changeOwnPwdForm: document.getElementById('changeOwnPwdForm'),
    ownNewPwdInput: document.getElementById('ownNewPwdInput'),
    ownConfirmPwdInput: document.getElementById('ownConfirmPwdInput'),
    ownPwdMessage: document.getElementById('ownPwdMessage'),
    submitOwnPwdBtn: document.getElementById('submitOwnPwdBtn'),

    // Admin Reset Password Modal
    adminResetPwdModal: document.getElementById('adminResetPwdModal'),
    closeAdminResetPwdModal: document.getElementById('closeAdminResetPwdModal'),
    resetPwdTargetLabel: document.getElementById('resetPwdTargetLabel'),
    adminResetPwdForm: document.getElementById('adminResetPwdForm'),
    adminResetPwdInput: document.getElementById('adminResetPwdInput'),
    genResetPwdBtn: document.getElementById('genResetPwdBtn'),
    adminResetPwdMessage: document.getElementById('adminResetPwdMessage'),
    cancelAdminResetPwdBtn: document.getElementById('cancelAdminResetPwdBtn'),
    submitAdminResetPwdBtn: document.getElementById('submitAdminResetPwdBtn'),

    // History & Leaderboard
    historyStorageHint: document.getElementById('historyStorageHint'),
    historyLangFilter: document.getElementById('historyLangFilter'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
    statTotalSessions: document.getElementById('statTotalSessions'),
    statBestSpeed: document.getElementById('statBestSpeed'),
    statAvgSpeed: document.getElementById('statAvgSpeed'),
    statAvgAcc: document.getElementById('statAvgAcc'),
    historyTableBody: document.getElementById('historyTableBody'),
    historyEmptyState: document.getElementById('historyEmptyState'),

    leaderboardSourceHint: document.getElementById('leaderboardSourceHint'),
    leaderboardBoardTabs: document.getElementById('leaderboardBoardTabs'),
    leaderboardLangTabs: document.getElementById('leaderboardLangTabs'),
    leaderboardTableHead: document.getElementById('leaderboardTableHead'),
    leaderboardTableBody: document.getElementById('leaderboardTableBody'),

    // Classroom Code (Student)
    joinClassroomForm: document.getElementById('joinClassroomForm'),
    joinCodeInput: document.getElementById('joinCodeInput'),
    joinClassInput: document.getElementById('joinClassInput'),
    joinStudentNameInput: document.getElementById('joinStudentNameInput'),
    joinStudentNoInput: document.getElementById('joinStudentNoInput'),
    joinClassroomMessage: document.getElementById('joinClassroomMessage'),
    joinClassroomBtn: document.getElementById('joinClassroomBtn'),
    classroomModeTip: document.getElementById('classroomModeTip'),

    // Mindmap View & Modals
    mmTaskBanner: document.getElementById('mmTaskBanner'),
    mmBannerCode: document.getElementById('mmBannerCode'),
    mmBannerTitle: document.getElementById('mmBannerTitle'),
    mmBannerMeta: document.getElementById('mmBannerMeta'),
    mmBannerDesc: document.getElementById('mmBannerDesc'),
    mmTaskFeedbackChip: document.getElementById('mmTaskFeedbackChip'),
    mmSubmitWorkBtn: document.getElementById('mmSubmitWorkBtn'),
    mmExitTaskBtn: document.getElementById('mmExitTaskBtn'),
    mmFreeBar: document.getElementById('mmFreeBar'),
    mmOpenJoinBtn: document.getElementById('mmOpenJoinBtn'),
    mmResetCanvasBtn: document.getElementById('mmResetCanvasBtn'),
    mmMyTasksBar: document.getElementById('mmMyTasksBar'),
    mmMyTaskPills: document.getElementById('mmMyTaskPills'),
    mmAddChildBtn: document.getElementById('mmAddChildBtn'),
    mmAddSiblingBtn: document.getElementById('mmAddSiblingBtn'),
    mmEditNodeBtn: document.getElementById('mmEditNodeBtn'),
    mmMoveUpBtn: document.getElementById('mmMoveUpBtn'),
    mmMoveDownBtn: document.getElementById('mmMoveDownBtn'),
    mmDeleteNodeBtn: document.getElementById('mmDeleteNodeBtn'),
    mmColorSwatches: document.getElementById('mmColorSwatches'),
    mmUndoBtn: document.getElementById('mmUndoBtn'),
    mmRedoBtn: document.getElementById('mmRedoBtn'),
    mmLayoutSelector: document.getElementById('mmLayoutSelector'),
    mmZoomOutBtn: document.getElementById('mmZoomOutBtn'),
    mmZoomLabel: document.getElementById('mmZoomLabel'),
    mmZoomInBtn: document.getElementById('mmZoomInBtn'),
    mmFitBtn: document.getElementById('mmFitBtn'),
    mmExportPngBtn: document.getElementById('mmExportPngBtn'),
    mmCanvasContainer: document.getElementById('mmCanvasContainer'),
    mmNodeCounter: document.getElementById('mmNodeCounter'),

    joinMindmapModal: document.getElementById('joinMindmapModal'),
    closeJoinMindmapModal: document.getElementById('closeJoinMindmapModal'),
    cancelJoinMindmapBtn: document.getElementById('cancelJoinMindmapBtn'),
    joinMindmapForm: document.getElementById('joinMindmapForm'),
    mmJoinCodeInput: document.getElementById('mmJoinCodeInput'),
    mmJoinClassInput: document.getElementById('mmJoinClassInput'),
    mmJoinNoInput: document.getElementById('mmJoinNoInput'),
    mmJoinNameInput: document.getElementById('mmJoinNameInput'),
    mmJoinMessage: document.getElementById('mmJoinMessage'),
    submitJoinMindmapBtn: document.getElementById('submitJoinMindmapBtn'),

    createMindmapTaskModal: document.getElementById('createMindmapTaskModal'),
    closeCreateMindmapModal: document.getElementById('closeCreateMindmapModal'),
    cancelCreateMindmapBtn: document.getElementById('cancelCreateMindmapBtn'),
    createMindmapTaskForm: document.getElementById('createMindmapTaskForm'),
    mmTaskTitleInput: document.getElementById('mmTaskTitleInput'),
    mmTaskClassSelect: document.getElementById('mmTaskClassSelect'),
    mmTaskClassInput: document.getElementById('mmTaskClassInput'),
    mmTaskRootInput: document.getElementById('mmTaskRootInput'),
    mmTaskValidDaysSelect: document.getElementById('mmTaskValidDaysSelect'),
    mmTaskPresetPills: document.getElementById('mmTaskPresetPills'),
    mmTaskBranchesInput: document.getElementById('mmTaskBranchesInput'),
    mmTaskDescInput: document.getElementById('mmTaskDescInput'),
    createMindmapMessage: document.getElementById('createMindmapMessage'),
    submitCreateMindmapBtn: document.getElementById('submitCreateMindmapBtn'),

    mindmapDetailModal: document.getElementById('mindmapDetailModal'),
    closeMmDetailModal: document.getElementById('closeMmDetailModal'),
    mmDetailBadge: document.getElementById('mmDetailBadge'),
    mmDetailTitle: document.getElementById('mmDetailTitle'),
    mmDetailBigCode: document.getElementById('mmDetailBigCode'),
    mmCopyCodeBtn: document.getElementById('mmCopyCodeBtn'),
    mmCopyShareLinkBtn: document.getElementById('mmCopyShareLinkBtn'),
    mmExportCsvBtn: document.getElementById('mmExportCsvBtn'),
    mmGradeWorkspace: document.getElementById('mmGradeWorkspace'),
    mmGradeStudentTitle: document.getElementById('mmGradeStudentTitle'),
    mmGradeStudentMeta: document.getElementById('mmGradeStudentMeta'),
    mmPreviewFitBtn: document.getElementById('mmPreviewFitBtn'),
    mmPreviewDownloadBtn: document.getElementById('mmPreviewDownloadBtn'),
    mmClosePreviewBtn: document.getElementById('mmClosePreviewBtn'),
    mmPreviewContainer: document.getElementById('mmPreviewContainer'),
    mmGradeForm: document.getElementById('mmGradeForm'),
    mmGradeSelectPills: document.getElementById('mmGradeSelectPills'),
    mmGradeCommentInput: document.getElementById('mmGradeCommentInput'),
    mmSaveGradeBtn: document.getElementById('mmSaveGradeBtn'),
    mmGradeMessage: document.getElementById('mmGradeMessage'),
    mmDetailSubCount: document.getElementById('mmDetailSubCount'),
    mmDetailSubsBody: document.getElementById('mmDetailSubsBody'),
    mmDetailSubsEmpty: document.getElementById('mmDetailSubsEmpty'),
    mmDetailUnsubSection: document.getElementById('mmDetailUnsubSection'),
    mmDetailUnsubCount: document.getElementById('mmDetailUnsubCount'),
    mmDetailUnsubList: document.getElementById('mmDetailUnsubList'),

    // Teacher Console
    teacherBackendHint: document.getElementById('teacherBackendHint'),
    teacherRefreshBtn: document.getElementById('teacherRefreshBtn'),
    openCreateMindmapBtn: document.getElementById('openCreateMindmapBtn'),
    openCreateAssignmentBtn: document.getElementById('openCreateAssignmentBtn'),
    teacherLoginNotice: document.getElementById('teacherLoginNotice'),
    teacherClassToolbar: document.getElementById('teacherClassToolbar'),
    teacherClassFilter: document.getElementById('teacherClassFilter'),
    teacherSubTabs: document.getElementById('teacherSubTabs'),
    tStatAssignments: document.getElementById('tStatAssignments'),
    tStatActive: document.getElementById('tStatActive'),
    tStatSubmissions: document.getElementById('tStatSubmissions'),
    tStatStorageMode: document.getElementById('tStatStorageMode'),
    teacherLoadingBox: document.getElementById('teacherLoadingBox'),
    teacherAssignmentsSection: document.getElementById('teacherAssignmentsSection'),
    teacherAssignmentList: document.getElementById('teacherAssignmentList'),
    teacherEmptyState: document.getElementById('teacherEmptyState'),
    teacherMindmapsSection: document.getElementById('teacherMindmapsSection'),
    teacherMindmapList: document.getElementById('teacherMindmapList'),
    teacherMindmapEmpty: document.getElementById('teacherMindmapEmpty'),
    teacherRosterSection: document.getElementById('teacherRosterSection'),
    teacherRosterBody: document.getElementById('teacherRosterBody'),
    teacherRosterEmpty: document.getElementById('teacherRosterEmpty'),

    // Create Assignment Modal
    createAssignmentModal: document.getElementById('createAssignmentModal'),
    closeCreateAsgnModal: document.getElementById('closeCreateAsgnModal'),
    cancelCreateAsgnBtn: document.getElementById('cancelCreateAsgnBtn'),
    createAssignmentForm: document.getElementById('createAssignmentForm'),
    asgnTitleInput: document.getElementById('asgnTitleInput'),
    asgnClassSelect: document.getElementById('asgnClassSelect'),
    asgnClassInput: document.getElementById('asgnClassInput'),
    asgnLangSelect: document.getElementById('asgnLangSelect'),
    asgnModeSelect: document.getElementById('asgnModeSelect'),
    asgnDurationField: document.getElementById('asgnDurationField'),
    asgnDurationSelect: document.getElementById('asgnDurationSelect'),
    asgnCustomDurationInput: document.getElementById('asgnCustomDurationInput'),
    asgnMaxAttemptsSelect: document.getElementById('asgnMaxAttemptsSelect'),
    asgnGradePresetSelect: document.getElementById('asgnGradePresetSelect'),
    asgnValidDaysSelect: document.getElementById('asgnValidDaysSelect'),
    asgnPinyinField: document.getElementById('asgnPinyinField'),
    asgnPinyinSelect: document.getElementById('asgnPinyinSelect'),
    asgnTemplatePicker: document.getElementById('asgnTemplatePicker'),
    asgnContentInput: document.getElementById('asgnContentInput'),
    createAsgnMessage: document.getElementById('createAsgnMessage'),
    submitCreateAsgnBtn: document.getElementById('submitCreateAsgnBtn'),

    // Assignment Detail Modal
    assignmentDetailModal: document.getElementById('assignmentDetailModal'),
    closeDetailAsgnModal: document.getElementById('closeDetailAsgnModal'),
    detailAsgnBadge: document.getElementById('detailAsgnBadge'),
    detailAsgnTitle: document.getElementById('detailAsgnTitle'),
    detailBigCode: document.getElementById('detailBigCode'),
    copyCodeBtn: document.getElementById('copyCodeBtn'),
    copyShareLinkBtn: document.getElementById('copyShareLinkBtn'),
    exportCsvBtn: document.getElementById('exportCsvBtn'),
    detailSubCount: document.getElementById('detailSubCount'),
    detailSubmissionsBody: document.getElementById('detailSubmissionsBody'),
    detailSubmissionsEmpty: document.getElementById('detailSubmissionsEmpty'),
    detailUnsubmittedSection: document.getElementById('detailUnsubmittedSection'),
    detailUnsubCount: document.getElementById('detailUnsubCount'),
    detailUnsubmittedList: document.getElementById('detailUnsubmittedList'),
    addLeaveForm: document.getElementById('addLeaveForm'),
    leaveStudentNameInput: document.getElementById('leaveStudentNameInput'),
    leaveReasonInput: document.getElementById('leaveReasonInput'),
    detailLeavesList: document.getElementById('detailLeavesList'),

    // Admin Console
    openSingleCreateUserBtn: document.getElementById('openSingleCreateUserBtn'),
    openBulkCreateUserBtn: document.getElementById('openBulkCreateUserBtn'),
    adminExportUsersBtn: document.getElementById('adminExportUsersBtn'),
    adminSearchInput: document.getElementById('adminSearchInput'),
    adminRoleFilter: document.getElementById('adminRoleFilter'),
    adminClassFilter: document.getElementById('adminClassFilter'),
    adminSortSelect: document.getElementById('adminSortSelect'),
    adminRefreshBtn: document.getElementById('adminRefreshBtn'),
    aStatTotal: document.getElementById('aStatTotal'),
    aStatAdmins: document.getElementById('aStatAdmins'),
    aStatTeachers: document.getElementById('aStatTeachers'),
    aStatStudents: document.getElementById('aStatStudents'),
    adminBulkActionBar: document.getElementById('adminBulkActionBar'),
    adminSelectedCount: document.getElementById('adminSelectedCount'),
    adminClearSelectBtn: document.getElementById('adminClearSelectBtn'),
    adminBulkClassBtn: document.getElementById('adminBulkClassBtn'),
    adminBulkPwdBtn: document.getElementById('adminBulkPwdBtn'),
    adminBulkEnableBtn: document.getElementById('adminBulkEnableBtn'),
    adminBulkDisableBtn: document.getElementById('adminBulkDisableBtn'),
    adminBulkDeleteBtn: document.getElementById('adminBulkDeleteBtn'),
    adminSelectAllCheckbox: document.getElementById('adminSelectAllCheckbox'),
    adminUsersTableBody: document.getElementById('adminUsersTableBody'),
    adminUsersEmpty: document.getElementById('adminUsersEmpty'),

    // Admin Create Users Modal (Single / Bulk)
    adminCreateUserModal: document.getElementById('adminCreateUserModal'),
    closeAdminCreateUserModal: document.getElementById('closeAdminCreateUserModal'),
    adminCreateTabs: document.getElementById('adminCreateTabs'),
    adminSingleUserForm: document.getElementById('adminSingleUserForm'),
    newUserRoleSelect: document.getElementById('newUserRoleSelect'),
    newUserNameInput: document.getElementById('newUserNameInput'),
    newUserEmailInput: document.getElementById('newUserEmailInput'),
    newUserPasswordInput: document.getElementById('newUserPasswordInput'),
    genRandomPwdBtn: document.getElementById('genRandomPwdBtn'),
    newUserSingleClassRow: document.getElementById('newUserSingleClassRow'),
    newUserClassInput: document.getElementById('newUserClassInput'),
    newUserNoInput: document.getElementById('newUserNoInput'),
    newUserTeacherClassesWrap: document.getElementById('newUserTeacherClassesWrap'),
    newUserSelectedClassesCount: document.getElementById('newUserSelectedClassesCount'),
    newUserTeacherClassesGrid: document.getElementById('newUserTeacherClassesGrid'),
    cancelSingleUserBtn: document.getElementById('cancelSingleUserBtn'),
    submitSingleUserBtn: document.getElementById('submitSingleUserBtn'),
    adminBulkUserForm: document.getElementById('adminBulkUserForm'),
    bulkDefaultRoleSelect: document.getElementById('bulkDefaultRoleSelect'),
    bulkDefaultClassInput: document.getElementById('bulkDefaultClassInput'),
    bulkDefaultPwdInput: document.getElementById('bulkDefaultPwdInput'),
    downloadUserCsvTplBtn: document.getElementById('downloadUserCsvTplBtn'),
    bulkCsvFileInput: document.getElementById('bulkCsvFileInput'),
    bulkPreviewCount: document.getElementById('bulkPreviewCount'),
    bulkUsersTextarea: document.getElementById('bulkUsersTextarea'),
    cancelBulkUserBtn: document.getElementById('cancelBulkUserBtn'),
    submitBulkUserBtn: document.getElementById('submitBulkUserBtn'),
    adminCreateResultBox: document.getElementById('adminCreateResultBox'),

    // Pick Teacher Classes Modal
    pickClassesModal: document.getElementById('pickClassesModal'),
    closePickClassesModal: document.getElementById('closePickClassesModal'),
    pickClassesTeacherBadge: document.getElementById('pickClassesTeacherBadge'),
    pickClassesCountBadge: document.getElementById('pickClassesCountBadge'),
    pickClassesSelectAllBtn: document.getElementById('pickClassesSelectAllBtn'),
    pickClassesClearBtn: document.getElementById('pickClassesClearBtn'),
    pickClassesGroups: document.getElementById('pickClassesGroups'),
    pickCustomClassInput: document.getElementById('pickCustomClassInput'),
    pickCustomClassAddBtn: document.getElementById('pickCustomClassAddBtn'),
    cancelPickClassesBtn: document.getElementById('cancelPickClassesBtn'),
    savePickClassesBtn: document.getElementById('savePickClassesBtn'),
  };

  // ======================== 工具函式 ========================
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isChineseLang(lang) {
    return lang === 'zh-TW' || lang === 'zh-CN';
  }

  function formatClock(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds || 0));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function formatDurationLabel(totalSeconds) {
    const s = Math.max(0, Math.round(totalSeconds || 0));
    if (s >= 60 && s % 60 === 0) return `${s / 60} 分鐘`;
    if (s >= 60) return `${Math.floor(s / 60)} 分 ${s % 60} 秒`;
    return `${s} 秒`;
  }

  function formatDateShort(iso) {
    try {
      const d = new Date(iso);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${y}/${m}/${day} ${hh}:${mm}`;
    } catch {
      return '-';
    }
  }

  function showAntiCheatToast(msg) {
    dom.antiCheatToast.textContent = '⚠️ ' + msg;
    dom.antiCheatToast.classList.remove('hidden');
    if (state.toastTimer) window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => {
      dom.antiCheatToast.classList.add('hidden');
    }, 4500);
  }

  // ======================== 偏好與鍵盤顯示 ========================
  function applyPrefs() {
    document.documentElement.dataset.theme = state.prefs.theme || 'light';
    document.documentElement.style.setProperty('--typing-font-scale', String(state.prefs.fontScale || 1));
    dom.themeIcon.textContent = state.prefs.theme === 'light' ? '🌙' : '☀️';

    dom.warmupToggleBtn.setAttribute('aria-pressed', String(state.prefs.warmupEnabled));
    dom.soundToggleBtn.setAttribute('aria-pressed', String(state.prefs.sound));
    dom.soundIcon.textContent = state.prefs.sound ? '🔊' : '🔇';

    dom.keyboardToggleBtn.setAttribute('aria-pressed', String(state.prefs.showKeyboard));
    dom.keyboardPanel.classList.toggle('hidden', !state.prefs.showKeyboard);

    if (state.prefs.assistMode !== 'none' && state.prefs.assistMode !== 'pinyin') {
      state.prefs = Storage.savePrefs({ assistMode: 'pinyin' });
    }

    dom.assistSelector.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.assist === state.prefs.assistMode);
    });

    Keyboard.render(dom.virtualKeyboard, state.lang);
  }

  function getRoleEmoji(role) {
    if (role === 'admin') return '👑';
    if (role === 'teacher') return '👩‍🏫';
    if (role === 'guest') return '👋';
    return '🎒';
  }

  function updateAccountUI() {
    const user = Storage.getUser();
    const isCloud = Storage.isCloudEnabled();
    if (!user) return;

    const isGuestUser = user.role === 'guest';
    dom.accountLabel.textContent = isGuestUser ? '登入帳號' : user.displayName;
    dom.topbarLogoutBtn.classList.toggle('hidden', isGuestUser);
    dom.backendStatusDot.classList.toggle('cloud', isCloud && user.isCloud);

    const roleLabel = Storage.getRoleLabel(user.role);
    dom.topbarRoleBadge.textContent = `${getRoleEmoji(user.role)} ${roleLabel}`;
    dom.topbarRoleBadge.className = `role-mini-badge role-${user.role}`;

    // 依角色顯示或隱藏專屬導覽頁籤
    dom.navTeacherTab.classList.toggle('hidden', user.role !== 'teacher' && user.role !== 'admin');
    dom.navAdminTab.classList.toggle('hidden', user.role !== 'admin');

    // 已登入學生自動帶入班級、座號與姓名
    if (!isGuestUser) {
      if (dom.joinClassInput && user.className) dom.joinClassInput.value = user.className;
      if (dom.joinStudentNoInput && user.studentNo) dom.joinStudentNoInput.value = user.studentNo;
      if (dom.joinStudentNameInput && user.displayName) dom.joinStudentNameInput.value = user.displayName;
    }
  }

  function showAuthGate() {
    stopTimer();
    if (dom.bootSplash) dom.bootSplash.classList.add('hidden');
    dom.appShell.classList.add('hidden');
    dom.authGateScreen.classList.remove('hidden');

    const isCloud = Storage.isCloudEnabled();
    const err = Storage.getCloudInitError();
    dom.gateCloudError.classList.toggle('hidden', !err);
    if (err) {
      dom.gateCloudError.textContent = '目前無法連線至伺服器，請稍後再試或檢查網路連線。';
    }

    dom.gateCloudAuthBox.classList.toggle('hidden', !isCloud);
    dom.gateOfflineDemoBox.classList.toggle('hidden', isCloud);
    dom.gateAuthMessage.classList.add('hidden');
  }

  function enterAuthenticatedApp(preferredView) {
    const user = Storage.getUser();
    if (!user) {
      showAuthGate();
      return;
    }

    if (dom.bootSplash) dom.bootSplash.classList.add('hidden');
    dom.authGateScreen.classList.add('hidden');
    dom.appShell.classList.remove('hidden');

    updateAccountUI();
    renderCategories();
    loadPassage(false);

    const params = new URLSearchParams(window.location.search);
    const urlCode = params.get('code');
    const urlMmCode = params.get('mmcode');
    if (urlMmCode && /^[0-9]{6}$/.test(urlMmCode.trim())) {
      switchView('mindmap');
      openJoinMindmapModal(urlMmCode.trim());
    } else if (urlCode && /^[0-9]{6}$/.test(urlCode.trim())) {
      dom.joinCodeInput.value = urlCode.trim();
      switchView('classroom');
    } else if (preferredView) {
      switchView(preferredView);
    } else if (user.role === 'admin') {
      switchView('admin');
    } else if (user.role === 'teacher') {
      switchView('teacher');
    } else {
      switchView('practice');
    }
  }

  // ======================== 開考前輸入法暖身檢測 ========================
  function needsWarmup() {
    return state.prefs.warmupEnabled && !state.warmupPassed[state.lang];
  }

  function showWarmupIfNeeded() {
    if (!needsWarmup()) {
      dom.warmupOverlay.classList.add('hidden');
      focusTypingInput();
      return;
    }

    const word = WARMUP_WORDS[state.lang] || 'hello';
    dom.warmupTargetWord.textContent = word;
    dom.warmupPrompt.innerHTML = isChineseLang(state.lang)
      ? `請先試打 <strong>${escapeHtml(word)}</strong>，確認系統已切換至中文輸入法`
      : `請先試打 <strong>${escapeHtml(word)}</strong>，確認系統已切換至英文鍵盤`;
    dom.warmupInput.value = '';
    dom.warmupFeedback.textContent = '輸入正確後將自動開始練習';
    dom.warmupOverlay.classList.remove('hidden');
    dom.focusOverlay.classList.add('hidden');
    window.setTimeout(() => dom.warmupInput.focus({ preventScroll: true }), 30);
  }

  function passWarmup() {
    state.warmupPassed[state.lang] = true;
    dom.warmupOverlay.classList.add('hidden');
    if (state.prefs.sound) Keyboard.playSound('chime');
    focusTypingInput();
  }

  // ======================== 題庫與字元 DOM 建構 ========================
  function renderCategories() {
    const cats = Texts.getCategories(state.lang);
    const customList = Storage.getCustomTexts();
    if (customList.length > 0) {
      cats.push({ id: 'custom', label: '自訂文章' });
    }

    if (!cats.some((c) => c.id === state.category)) {
      state.category = cats[0].id;
    }

    dom.assistControlGroup.classList.toggle('hidden', !isChineseLang(state.lang));

    dom.categorySelector.innerHTML = '';
    cats.forEach((cat) => {
      const btn = document.createElement('button');
      btn.className = 'seg-btn' + (cat.id === state.category ? ' active' : '');
      btn.dataset.category = cat.id;
      btn.textContent = cat.label;
      btn.addEventListener('click', () => {
        state.category = cat.id;
        state.pickerCollapsed = false;
        dom.passagePickerPanel.classList.toggle('hidden', !(state.lang === 'zh-TW' && cat.id === 'poems'));
        renderCategories();
        loadPassage(false);
      });
      dom.categorySelector.appendChild(btn);
    });
  }

  function getEffectiveAssistMode() {
    if (state.activeAssignment && isChineseLang(state.lang)) {
      return state.activeAssignment.assignment.allow_pinyin !== false ? 'pinyin' : 'none';
    }
    return state.prefs.assistMode;
  }

  function createCharSpan(ch) {
    const span = document.createElement('span');
    const isPunct = isChineseLang(state.lang) && /[，。、！？；：「」『』（）《》—…·,\.!?;:]/.test(ch);
    span.className = 'char' + (ch === ' ' ? ' space-char' : '') + (isPunct ? ' punct-char' : '');

    // 中文模式下依目前有效設定（自由練習看個人偏好，測評模式強制依老師設定）加上 Ruby 拼音上標
    const assist = getEffectiveAssistMode();
    if (isChineseLang(state.lang) && assist === 'pinyin' && /[\u4e00-\u9fff]/.test(ch)) {
      const guide = ImeData.getCharGuide(ch, assist, state.lang);
      if (guide && guide.ruby) {
        span.classList.add('has-ruby');
        const ruby = document.createElement('ruby');
        const base = document.createElement('span');
        base.className = 'ruby-base';
        base.textContent = ch;
        const rt = document.createElement('rt');
        rt.textContent = guide.ruby;
        ruby.appendChild(base);
        ruby.appendChild(rt);
        span.appendChild(ruby);
        return span;
      }
    }

    span.textContent = ch;
    return span;
  }

  /**
   * 建構題目 DOM：英文模式將單字以 .word-token 包覆，徹底避免行尾腰斬單字
   */
  function appendTextToDisplay(str) {
    const frag = document.createDocumentFragment();
    if (state.lang === 'en') {
      let currentWord = null;
      for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        const span = createCharSpan(ch);
        state.charSpans.push(span);

        if (ch === ' ') {
          if (currentWord) {
            frag.appendChild(currentWord);
            currentWord = null;
          }
          frag.appendChild(span);
        } else {
          if (!currentWord) {
            currentWord = document.createElement('span');
            currentWord.className = 'word-token';
          }
          currentWord.appendChild(span);
        }
      }
      if (currentWord) frag.appendChild(currentWord);
    } else {
      for (let i = 0; i < str.length; i++) {
        const span = createCharSpan(str[i]);
        state.charSpans.push(span);
        frag.appendChild(span);
      }
    }
    dom.textDisplay.appendChild(frag);
  }

  function renderTargetSpans() {
    const isZh = isChineseLang(state.lang);
    const hasPinyin = isZh && getEffectiveAssistMode() === 'pinyin';
    dom.textDisplay.classList.toggle('lang-en', !isZh);
    dom.textDisplay.classList.toggle('lang-zh', isZh);
    dom.textDisplay.classList.toggle('has-pinyin', hasPinyin);

    state.charSpans = [];
    dom.textDisplay.innerHTML = '';
    appendTextToDisplay(state.targetText);
  }

  function getSelectablePassages() {
    if (state.category === 'custom') {
      return Storage.getCustomTexts();
    }
    return Texts.getPassagesByCategory(state.lang, state.category);
  }

  function renderPassagePicker() {
    if (state.activeAssignment) {
      dom.togglePickerBtn.classList.add('hidden');
      dom.passagePickerPanel.classList.add('hidden');
      return;
    }
    const items = getSelectablePassages();
    const hasPicker = items.length > 1;
    dom.togglePickerBtn.classList.toggle('hidden', !hasPicker);

    if (!hasPicker) {
      dom.passagePickerPanel.classList.add('hidden');
      return;
    }

    // 古詩詞分類預設顯示面板，其他多篇分類點「選篇」即可展開
    const isPoems = state.lang === 'zh-TW' && state.category === 'poems';
    if (isPoems) {
      dom.passagePickerPanel.classList.remove('hidden');
    }

    const catLabel = Texts.getCategoryLabel(state.lang, state.category);
    dom.pickerPanelTitle.textContent = isPoems
      ? `選擇古詩詞（共 ${items.length} 首，點選一首開始練習）`
      : `選擇${catLabel}（共 ${items.length} 篇）`;

    dom.passagePickerPanel.classList.toggle('collapsed', state.pickerCollapsed);
    dom.pickerCollapseBtn.textContent = state.pickerCollapsed ? '展開選單 ▼' : '收合選單 ▲';

    dom.passagePickerGrid.innerHTML = '';
    items.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isActive = state.passage && state.passage.id === item.id;
      btn.className = 'picker-card' + (isActive ? ' active' : '');

      const authorHtml = item.author
        ? `<span class="picker-card-author">${escapeHtml(item.author)}</span>`
        : '';
      const subText = item.pinyin
        ? item.pinyin
        : item.content.slice(0, 14) + (item.content.length > 14 ? '…' : '');
      const lenText = `${item.content.length} 字`;

      btn.innerHTML = `
        <div class="picker-card-top">
          <span class="picker-card-name">${escapeHtml(item.title)}</span>
          ${authorHtml}
        </div>
        <div class="picker-card-meta">
          <span class="picker-card-pinyin">${escapeHtml(subText)}</span>
          <span class="picker-card-len">${escapeHtml(lenText)}</span>
        </div>
      `;

      btn.addEventListener('click', () => {
        loadPassage(false, item, true);
      });
      dom.passagePickerGrid.appendChild(btn);
    });
  }

  function loadPassage(advance, customOverride, keepCategory) {
    stopTimer();
    let passage;
    if (customOverride) {
      passage = customOverride;
      if (!keepCategory) {
        state.category = 'custom';
        renderCategories();
      }
    } else if (state.category === 'custom') {
      const list = Storage.getCustomTexts();
      if (list.length > 0) {
        const curIdx = list.findIndex((x) => state.passage && x.id === state.passage.id);
        const nextIdx = advance && curIdx >= 0 ? (curIdx + 1) % list.length : 0;
        passage = list[nextIdx];
      } else {
        state.category = Texts.getCategories(state.lang)[0].id;
        renderCategories();
        passage = Texts.getPassage(state.lang, state.category, null);
      }
    } else {
      passage = Texts.getPassage(
        state.lang,
        state.category,
        advance && state.passage ? state.passage.id : null
      );
    }

    state.passage = passage;
    state.targetText = passage.content;
    renderPassagePicker();
    resetSessionState();
  }

  function resetSessionState() {
    stopTimer();
    state.committedText = '';
    state.isComposing = false;
    state.composingText = '';
    state.started = false;
    state.finished = false;
    state.startTime = 0;
    state.elapsedSeconds = 0;
    state.speedSamples = [];
    state.lastSampleSec = 0;
    state.maxCombo = 0;
    state.antiCheat.reset();

    dom.imeInput.value = '';
    dom.imeBubble.classList.add('hidden');
    dom.imeBubble.textContent = '';
    dom.antiCheatToast.classList.add('hidden');
    dom.comboPill.classList.add('hidden');

    dom.passageBadge.textContent = `${Texts.getLanguageLabel(state.lang)} · ${Texts.getCategoryLabel(state.lang, state.category)}`;
    dom.passageTitle.textContent = state.passage
      ? (state.passage.author ? `${state.passage.title}（${state.passage.author}）` : state.passage.title)
      : '';

    dom.textDisplay.classList.toggle('lang-en', state.lang === 'en');
    dom.textDisplay.style.transform = 'translateY(0px)';
    renderTargetSpans();

    if (isChineseLang(state.lang)) {
      dom.speedUnitLabel.textContent = '速度（字/分）';
      dom.liveSecondarySpeed.textContent = '中文 CPM 基準';
    } else {
      dom.speedUnitLabel.textContent = '速度（WPM）';
      dom.liveSecondarySpeed.textContent = '0 CPM';
    }

    dom.timerTitle.textContent = state.mode === 'time' ? '剩餘時間' : '已用時間';
    dom.liveTimer.textContent = state.mode === 'time' ? formatClock(state.duration) : '00:00';
    dom.liveSpeed.textContent = '0';
    dom.liveAccuracy.textContent = '100%';
    dom.liveCharsSummary.textContent = `0 / ${state.targetText.length} 字`;
    dom.liveProgressText.textContent = '進度 0%';
    dom.liveErrors.textContent = '0 / 0';
    dom.imeStatusText.textContent = '就緒 · 直接開始打字';
    dom.progressBar.style.width = '0%';

    updateTypingVisuals();
    showWarmupIfNeeded();
  }

  function appendMoreTextForTimedMode() {
    // 古詩詞、自訂文章與教師測評皆為獨立完整篇目，絕不自動拼接其他文章
    if (
      state.mode !== 'time' ||
      state.activeAssignment ||
      state.category === 'custom' ||
      state.category === 'poems'
    ) {
      return;
    }
    const extra = Texts.getPassage(state.lang, state.category, state.passage ? state.passage.id : null);
    if (!extra || !extra.content) return;
    const sep = state.lang === 'en' ? ' ' : '';
    const addition = sep + extra.content;
    state.targetText += addition;
    appendTextToDisplay(addition);
  }

  // ======================== 核心計算與畫面更新 ========================
  function computeMetrics(alignment) {
    const a = alignment || Engine.alignTexts(state.targetText, state.committedText);
    const evaluated = a.correctCount + a.wrongCount + a.missingCount;
    const elapsedMs = state.started ? Math.max(Date.now() - state.startTime, 500) : 0;
    const elapsedSec = elapsedMs / 1000;
    const minutes = elapsedSec > 0 ? elapsedSec / 60 : 0;

    // 淨有效正確字數計算速度（並設合理上限）
    const cpm = minutes > 0 ? Math.min(1800, Math.round(a.correctCount / minutes)) : 0;
    const wpm = minutes > 0
      ? (isChineseLang(state.lang) ? Math.min(350, cpm) : Math.min(350, Math.round((a.correctCount / 5) / minutes)))
      : 0;
    const accuracy = evaluated > 0 ? (a.correctCount / evaluated) * 100 : 100;

    return {
      alignment: a,
      evaluated,
      correct: a.correctCount,
      wrong: a.wrongCount,
      missing: a.missingCount,
      elapsedSec,
      cpm,
      wpm,
      accuracy,
    };
  }

  function updateGuideBar(nextChar) {
    const assist = isChineseLang(state.lang) ? getEffectiveAssistMode() : 'en';
    const hideGuide = isChineseLang(state.lang) && assist === 'none';
    dom.guideBar.classList.toggle('hidden', hideGuide);

    if (hideGuide || !nextChar) {
      Keyboard.highlightKeys([]);
      if (dom.keyboardTitle) {
        dom.keyboardTitle.textContent = hideGuide
          ? '五指指法鍵盤（目前為關閉拼音提示模式）'
          : '五指指法引導鍵盤';
      }
      return;
    }

    const guide = ImeData.getCharGuide(nextChar, assist, state.lang);
    if (!guide) {
      Keyboard.highlightKeys([]);
      if (dom.keyboardTitle) dom.keyboardTitle.textContent = '五指指法引導鍵盤';
      return;
    }

    // 計算目前拼音組字進度：學生每打一個拼音字母，鍵盤高亮立刻往前推進到下一顆按鍵
    let activeStep = 0;
    if (guide.pinyinSeq && state.isComposing && state.composingText) {
      const typedLetters = state.composingText.replace(/[^a-zA-Z]/g, '').toUpperCase();
      if (state.composingText.includes(nextChar)) {
        activeStep = guide.pinyinSeq.length; // 已出現候選字，高亮空格鍵選字
      } else if (typedLetters) {
        let matched = 0;
        while (
          matched < typedLetters.length &&
          matched < guide.pinyinSeq.length &&
          typedLetters[matched] === guide.pinyinSeq[matched]
        ) {
          matched++;
        }
        activeStep = matched;
      }
    }

    dom.guideCharBox.textContent = nextChar === ' ' ? '␣' : nextChar;
    dom.guideChips.innerHTML = guide.chips
      .map((c, idx) => {
        const sub = c.sub ? `<small>${escapeHtml(c.sub)}</small>` : '';
        let cls = 'guide-chip';
        if (guide.pinyinSeq) {
          if (idx < activeStep) cls += ' chip-done';
          else if (idx === activeStep) cls += ' chip-active';
        } else {
          cls += ' chip-active';
        }
        return `<span class="${cls}">${escapeHtml(c.key)}${sub}</span>`;
      })
      .join('');
    dom.guideInstruction.textContent = guide.instruction;

    Keyboard.highlightKeys(guide.keys, {
      activeIndex: activeStep,
      shiftKey: guide.shiftKey || null,
      hintChar: guide.hintChar || '',
    });

    // 動態更新虛擬鍵盤標題列，清楚顯示「現在要按哪一顆鍵＋哪根手指」
    if (dom.keyboardTitle && guide.keys && guide.keys.length > 0) {
      const nextKeyToken = guide.keys[Math.min(activeStep, guide.keys.length - 1)];
      const keyDisplay = nextKeyToken === 'SPACE' ? '空格 Space' : nextKeyToken;
      const fingerName = ImeData.getFingerName ? ImeData.getFingerName(nextKeyToken) : '對應手指';
      const punctNote = guide.hintChar ? ` → 標點「${guide.hintChar}」` : '';
      if (guide.shiftKey) {
        const shiftSide = guide.shiftKey === 'ShiftRight' ? '右手 Shift' : '左手 Shift';
        dom.keyboardTitle.textContent = `👉 下一個按鍵：【${shiftSide} ＋ ${keyDisplay}】${punctNote}（${fingerName}）`;
      } else if (guide.pinyinSeq) {
        const suffix = nextKeyToken === 'SPACE'
          ? `選字「${nextChar}」`
          : `拼音 ${guide.ruby}（第 ${activeStep + 1}/${guide.pinyinSeq.length} 碼）`;
        dom.keyboardTitle.textContent = `👉 下一個按鍵：【${keyDisplay}】${fingerName} · ${suffix}`;
      } else {
        dom.keyboardTitle.textContent = `👉 下一個按鍵：【${keyDisplay}】${punctNote}（${fingerName}）`;
      }
    } else if (dom.keyboardTitle) {
      dom.keyboardTitle.textContent = '五指指法引導鍵盤';
    }
  }

  function updateTypingVisuals() {
    const alignment = Engine.alignTexts(state.targetText, state.committedText);
    const cursorIdx = alignment.cursorIndex;

    if (alignment.currentCombo > state.maxCombo) {
      state.maxCombo = alignment.currentCombo;
    }
    if (alignment.currentCombo >= 3) {
      dom.comboPill.textContent = `🔥 ${alignment.currentCombo} 連擊`;
      dom.comboPill.classList.remove('hidden');
    } else {
      dom.comboPill.classList.add('hidden');
    }

    for (let i = 0; i < state.charSpans.length; i++) {
      const span = state.charSpans[i];
      span.classList.remove('correct', 'incorrect', 'missing', 'current', 'composing');
      const st = alignment.states[i];
      if (st === 'correct') span.classList.add('correct');
      else if (st === 'wrong') span.classList.add('incorrect');
      else if (st === 'missing') span.classList.add('missing');

      if (i === cursorIdx) {
        span.classList.add('current');
        if (state.isComposing) span.classList.add('composing');
      }
    }

    // 捲動同步與 IME 動態定位（使用不受 transform 影響的 offset 座標＋行底對齊，徹底避免跳行與標點抖動）
    const activeSpan = state.charSpans[Math.min(cursorIdx, state.charSpans.length - 1)];
    if (activeSpan) {
      let realTopInDisplay = 0;
      let realLeftInDisplay = 0;
      let node = activeSpan;
      while (node && node !== dom.textDisplay) {
        realTopInDisplay += node.offsetTop;
        realLeftInDisplay += node.offsetLeft;
        node = node.offsetParent;
      }

      const rowBottom = realTopInDisplay + activeSpan.offsetHeight;
      const hasPinyin = dom.textDisplay.classList.contains('has-pinyin');
      const anchorBottom = hasPinyin ? 132 : 112;
      const scrollShift = Math.max(0, Math.round(rowBottom - anchorBottom));
      dom.textDisplay.style.transform = `translateY(-${scrollShift}px)`;

      const relLeft = Math.max(20, Math.min(dom.textViewport.offsetLeft + realLeftInDisplay, dom.typingStage.clientWidth - 120));
      const relTop = Math.max(24, Math.min(dom.textViewport.offsetTop + realTopInDisplay - scrollShift, dom.typingStage.clientHeight - 30));

      dom.imeInput.style.left = relLeft + 'px';
      dom.imeInput.style.top = relTop + 'px';

      if (state.isComposing && state.composingText) {
        dom.imeBubble.textContent = state.composingText;
        dom.imeBubble.style.left = relLeft + 'px';
        dom.imeBubble.style.top = relTop + 'px';
        dom.imeBubble.classList.remove('hidden');
      } else {
        dom.imeBubble.classList.add('hidden');
      }
    }

    const nextChar = state.targetText[cursorIdx] || '';
    updateGuideBar(nextChar);

    const metrics = computeMetrics(alignment);
    const primarySpeed = isChineseLang(state.lang) ? metrics.cpm : metrics.wpm;
    dom.liveSpeed.textContent = String(primarySpeed);
    dom.liveSecondarySpeed.textContent = isChineseLang(state.lang)
      ? `總正確 ${metrics.correct} 字`
      : `${metrics.cpm} CPM`;
    dom.liveAccuracy.textContent = `${metrics.accuracy.toFixed(1)}%`;
    dom.liveCharsSummary.textContent = `${cursorIdx} / ${state.targetText.length} 字`;
    dom.liveErrors.textContent = `${metrics.wrong} / ${metrics.missing}`;

    let progressPct = 0;
    if (state.mode === 'time') {
      progressPct = state.started ? Math.min(100, (state.elapsedSeconds / state.duration) * 100) : 0;
      dom.liveProgressText.textContent = `已進度 ${cursorIdx} 字`;
    } else {
      progressPct = state.targetText.length > 0 ? Math.min(100, (cursorIdx / state.targetText.length) * 100) : 0;
      dom.liveProgressText.textContent = `進度 ${Math.round(progressPct)}%`;
    }
    dom.progressBar.style.width = `${progressPct}%`;

    return alignment;
  }

  // ======================== 計時與結算 ========================
  function startSessionIfNeeded() {
    if (state.started || state.finished) return;
    state.started = true;
    state.startTime = Date.now();
    state.elapsedSeconds = 0;
    state.speedSamples = [];
    state.lastSampleSec = 0;
    dom.imeStatusText.textContent = '測驗進行中...';

    state.timerId = window.setInterval(() => {
      if (state.finished) return;
      state.elapsedSeconds = Math.floor((Date.now() - state.startTime) / 1000);

      if (state.mode === 'time') {
        const remaining = Math.max(0, state.duration - state.elapsedSeconds);
        dom.liveTimer.textContent = formatClock(remaining);
      } else {
        dom.liveTimer.textContent = formatClock(state.elapsedSeconds);
      }

      const metrics = computeMetrics();
      const speedVal = isChineseLang(state.lang) ? metrics.cpm : metrics.wpm;

      if (state.elapsedSeconds >= 1 && state.elapsedSeconds !== state.lastSampleSec) {
        state.lastSampleSec = state.elapsedSeconds;
        state.speedSamples.push({ sec: state.elapsedSeconds, speed: speedVal });
      }

      updateTypingVisuals();

      if (state.mode === 'time' && state.elapsedSeconds >= state.duration) {
        finishSession();
      }
    }, 250);
  }

  function stopTimer() {
    if (state.timerId) {
      window.clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  async function finishSession() {
    if (state.finished) return;
    state.finished = true;
    stopTimer();
    dom.imeBubble.classList.add('hidden');
    dom.imeStatusText.textContent = '本輪已完成';
    if (state.prefs.sound) Keyboard.playSound('chime');

    const metrics = computeMetrics();
    const finalDuration = Math.max(1, Math.round(metrics.elapsedSec));
    const mainSpeed = isChineseLang(state.lang) ? metrics.cpm : metrics.wpm;
    const preset = state.activeAssignment ? state.activeAssignment.assignment.grade_preset : 'standard';
    let gradeObj = Engine.calculateGrade(state.lang, mainSpeed, metrics.accuracy, preset);
    const antiReport = state.antiCheat.getReport();
    const user = Storage.getUser() || { displayName: '訪客' };
    const displayName = state.activeAssignment ? state.activeAssignment.studentName : user.displayName;
    const createdAt = new Date().toISOString();

    const verifyCode = Engine.generateVerifyCode({
      displayName,
      language: state.lang,
      mainSpeed,
      accuracy: metrics.accuracy.toFixed(1),
      durationSeconds: finalDuration,
      createdAt,
    });

    if (state.speedSamples.length === 0) {
      state.speedSamples.push({ sec: finalDuration, speed: mainSpeed });
    }

    let submissionNotice = '';
    if (state.activeAssignment) {
      const asgn = state.activeAssignment.assignment;
      const subRes = await Storage.submitAssignmentAttempt({
        code: asgn.code,
        className: state.activeAssignment.className || asgn.class_name,
        studentName: state.activeAssignment.studentName,
        studentNo: state.activeAssignment.studentNo,
        wpm: metrics.wpm,
        cpm: metrics.cpm,
        accuracy: Number(metrics.accuracy.toFixed(1)),
        correctChars: metrics.correct,
        errorChars: metrics.wrong,
        missingChars: metrics.missing,
        durationSeconds: finalDuration,
        antiCheatPassed: antiReport.passed,
        verifyCode,
      });
      if (subRes && subRes.ok) {
        state.activeAssignment.attemptsUsed = subRes.attempt_number;
        updateActiveAssignmentBanner();
        if (subRes.grade) {
          gradeObj = Object.assign({}, gradeObj, { grade: subRes.grade });
        }
        submissionNotice = `✅ 已成功繳交作業！（第 ${subRes.attempt_number} / ${asgn.max_attempts} 次）`;
      } else {
        submissionNotice = `⚠️ 繳交未成功：${(subRes && subRes.error) || '請稍後再試'}`;
      }
    } else if (metrics.evaluated >= 3) {
      await Storage.saveRecord({
        language: state.lang,
        category: state.category,
        mode: state.mode,
        durationSeconds: finalDuration,
        wpm: metrics.wpm,
        cpm: metrics.cpm,
        accuracy: metrics.accuracy,
        correctChars: metrics.correct,
        errorChars: metrics.wrong,
        missingChars: metrics.missing,
        maxCombo: state.maxCombo,
        grade: gradeObj.grade,
        gradeTone: gradeObj.tone,
        antiCheatPassed: antiReport.passed,
        verifyCode,
      });
    }

    // 填入結算彈窗
    dom.resultBadge.textContent = state.activeAssignment
      ? `課堂測評 · 代碼 ${state.activeAssignment.assignment.code}`
      : `${Texts.getLanguageLabel(state.lang)} · ${Texts.getCategoryLabel(state.lang, state.category)}`;
    dom.resultGradeMedal.textContent = gradeObj.grade;
    dom.resultGradeMedal.className = 'grade-medal ' + gradeObj.tone;
    dom.resultGradeNote.textContent = submissionNotice
      ? `${submissionNotice}　${gradeObj.note}`
      : gradeObj.note;

    dom.resultNextBtn.classList.toggle('hidden', Boolean(state.activeAssignment));
    dom.certNameInput.value = displayName || '';

    dom.resultMainLabel.textContent = isChineseLang(state.lang) ? '每分鐘字數 (CPM)' : '每分鐘單字 (WPM)';
    dom.resultMainSpeed.textContent = String(mainSpeed);
    dom.resultSubSpeed.textContent = isChineseLang(state.lang)
      ? `驗證編號：${verifyCode}`
      : `${metrics.cpm} CPM · ${verifyCode}`;
    dom.resultAccuracy.textContent = `${metrics.accuracy.toFixed(1)}%`;
    dom.resultCharBreakdown.textContent = `正確 ${metrics.correct} · 錯 ${metrics.wrong} · 漏 ${metrics.missing}`;
    dom.resultTime.textContent = formatClock(finalDuration);
    dom.resultModeInfo.textContent = `最高連擊 ${state.maxCombo} · ${state.mode === 'time' ? formatDurationLabel(state.duration) + '計時' : '整篇完成'}`;

    // 弱鍵／常錯字前 5 名
    const weakPairs = Object.entries(metrics.alignment.wrongCharsMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    if (weakPairs.length === 0) {
      dom.weakCharsBox.textContent = '太棒了！本輪零錯漏字';
    } else {
      dom.weakCharsBox.innerHTML = weakPairs
        .map(([ch, cnt]) => `<span class="weak-chip">${escapeHtml(ch === ' ' ? '空格' : ch)} ×${cnt}</span>`)
        .join('');
    }

    // 防作弊狀態條
    dom.resultAntiCheat.textContent = `輸入檢核：${antiReport.summary}`;
    dom.resultAntiCheat.classList.toggle('warn', !antiReport.passed);

    // 成績單預填姓名
    state.lastCertPayload = {
      verifyCode,
      dateLabel: formatDateShort(createdAt),
      grade: gradeObj.grade,
      gradeTone: gradeObj.tone,
      displayName,
      passageTitle: state.passage ? state.passage.title : '練習文章',
      langLabel: Texts.getLanguageLabel(state.lang),
      modeLabel: state.mode === 'time' ? `${formatDurationLabel(state.duration)}計時` : '整篇完成',
      speedUnit: isChineseLang(state.lang) ? '速度 (字/分)' : '速度 (WPM)',
      mainSpeed,
      secondarySpeed: isChineseLang(state.lang) ? `正確 ${metrics.correct} 字` : `${metrics.cpm} CPM`,
      accuracy: metrics.accuracy.toFixed(1),
      correctCount: metrics.correct,
      wrongCount: metrics.wrong,
      missingCount: metrics.missing,
      maxCombo: state.maxCombo,
      durationSeconds: finalDuration,
      antiCheatPassed: antiReport.passed,
      antiCheatSummary: antiReport.summary,
    };

    renderSpeedChart(state.speedSamples);
    dom.resultModal.classList.remove('hidden');
  }

  function renderSpeedChart(samples) {
    if (!samples || samples.length === 0) {
      dom.resultChart.innerHTML = '';
      return;
    }
    const pts = samples.length === 1
      ? [{ sec: 0, speed: samples[0].speed }, samples[0]]
      : samples;

    const width = 580;
    const height = 108;
    const padX = 28;
    const padY = 14;
    const maxSpeed = Math.max(30, ...pts.map((p) => p.speed));
    const maxSec = Math.max(1, pts[pts.length - 1].sec);

    const coords = pts.map((p) => {
      const x = padX + (p.sec / maxSec) * (width - padX * 2);
      const y = height - padY - (p.speed / maxSpeed) * (height - padY * 2);
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
    });

    const linePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
    const areaPoints = `${coords[0].x},${height - padY} ${linePoints} ${coords[coords.length - 1].x},${height - padY}`;

    dom.resultChart.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-label="速度變化折線圖">
        <defs>
          <linearGradient id="speedAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.32" />
            <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        <line x1="${padX}" y1="${padY}" x2="${width - padX}" y2="${padY}" stroke="var(--border)" stroke-dasharray="3 4" />
        <line x1="${padX}" y1="${height - padY}" x2="${width - padX}" y2="${height - padY}" stroke="var(--border)" />
        <polygon points="${areaPoints}" fill="url(#speedAreaGrad)" />
        <polyline points="${linePoints}" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
        <text x="4" y="${padY + 4}" fill="var(--text-muted)" font-size="10">${maxSpeed}</text>
        <text x="8" y="${height - padY}" fill="var(--text-muted)" font-size="10">0</text>
        <text x="${width - padX - 24}" y="${height - 1}" fill="var(--text-muted)" font-size="10">${maxSec}s</text>
      </svg>
    `;
  }

  // ======================== 鍵盤、中文 IME 與防作弊輸入處理 ========================
  function commitText(text, isFromIme) {
    if (!text || state.finished || needsWarmup()) return;

    const check = state.antiCheat.inspectChunk(text, isFromIme);
    if (!check.allowed) {
      showAntiCheatToast(check.message);
      if (state.prefs.sound) Keyboard.playSound('error');
      return;
    }

    startSessionIfNeeded();

    const prevAlignment = Engine.alignTexts(state.targetText, state.committedText);
    state.committedText += text;

    const nextAlignment = updateTypingVisuals();

    // 若新輸入導致錯字數增加則播放錯誤音效
    const hadNewError = nextAlignment.wrongCount > prevAlignment.wrongCount;
    if (state.prefs.sound) {
      Keyboard.playSound(hadNewError ? 'error' : 'key');
    }

    if (state.mode === 'time' && nextAlignment.cursorIndex >= state.targetText.length - 12) {
      appendMoreTextForTimedMode();
    }

    if (nextAlignment.cursorIndex >= state.targetText.length) {
      finishSession();
    }
  }

  function handleBackspace() {
    if (state.finished || state.committedText.length === 0 || needsWarmup()) return;
    state.committedText = state.committedText.slice(0, -1);
    if (state.prefs.sound) Keyboard.playSound('key');
    updateTypingVisuals();
  }

  function focusTypingInput() {
    if (state.view !== 'practice' || needsWarmup()) return;
    if (!dom.resultModal.classList.contains('hidden')) return;
    if (!dom.customTextModal.classList.contains('hidden')) return;
    if (!dom.authModal.classList.contains('hidden')) return;
    if (!dom.createAssignmentModal.classList.contains('hidden')) return;
    if (!dom.assignmentDetailModal.classList.contains('hidden')) return;
    if (!dom.adminCreateUserModal.classList.contains('hidden')) return;
    if (!dom.pickClassesModal.classList.contains('hidden')) return;
    if (!dom.adminResetPwdModal.classList.contains('hidden')) return;
    if (!dom.joinMindmapModal.classList.contains('hidden')) return;
    if (!dom.createMindmapTaskModal.classList.contains('hidden')) return;
    if (!dom.mindmapDetailModal.classList.contains('hidden')) return;

    dom.imeInput.focus({ preventScroll: true });
    dom.typingCard.classList.add('focused');
    dom.focusOverlay.classList.add('hidden');
  }

  // 防剪貼簿貼上與拖曳灌入
  dom.imeInput.addEventListener('paste', (e) => {
    e.preventDefault();
    state.antiCheat.recordPasteAttempt();
    showAntiCheatToast('已攔截剪貼簿貼上！請使用鍵盤逐字輸入。');
    if (state.prefs.sound) Keyboard.playSound('error');
  });

  dom.imeInput.addEventListener('drop', (e) => {
    e.preventDefault();
    state.antiCheat.recordPasteAttempt();
    showAntiCheatToast('已攔截拖曳貼入文字！請使用鍵盤逐字輸入。');
  });

  // 中文 IME 組字事件
  dom.imeInput.addEventListener('compositionstart', () => {
    if (needsWarmup()) return;
    state.isComposing = true;
    state.composingText = '';
    dom.imeStatusText.textContent = '中文組字中...';
    startSessionIfNeeded();
    updateTypingVisuals();
  });

  dom.imeInput.addEventListener('compositionupdate', (e) => {
    state.isComposing = true;
    state.composingText = e.data || '';
    updateTypingVisuals();
  });

  dom.imeInput.addEventListener('compositionend', (e) => {
    state.isComposing = false;
    state.composingText = '';
    const finalStr = e.data || dom.imeInput.value;
    dom.imeInput.value = '';
    dom.imeStatusText.textContent = state.started ? '測驗進行中...' : '就緒 · 直接開始打字';
    commitText(finalStr, true);
  });

  dom.imeInput.addEventListener('input', (e) => {
    if (state.isComposing || e.isComposing) return;
    const val = dom.imeInput.value;
    if (!val) return;
    dom.imeInput.value = '';
    commitText(val, false);
  });

  dom.imeInput.addEventListener('keydown', (e) => {
    Keyboard.flashKey(e.code);

    if (e.key === 'Escape') {
      e.preventDefault();
      resetSessionState();
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      if (!state.activeAssignment) loadPassage(true);
      return;
    }

    if (state.isComposing || e.isComposing || e.keyCode === 229) return;

    if (e.key === 'Backspace' && dom.imeInput.value === '') {
      e.preventDefault();
      handleBackspace();
    }
  });

  dom.imeInput.addEventListener('blur', () => {
    dom.typingCard.classList.remove('focused');
    if (state.view === 'practice' && !state.finished && !needsWarmup()) {
      const anyModalOpen =
        !dom.resultModal.classList.contains('hidden') ||
        !dom.customTextModal.classList.contains('hidden') ||
        !dom.authModal.classList.contains('hidden');
      if (!anyModalOpen) {
        dom.focusOverlay.classList.remove('hidden');
      }
    }
  });

  dom.typingStage.addEventListener('click', (e) => {
    if (e.target.closest('.warmup-overlay')) return;
    focusTypingInput();
  });

  // 暖身檢測輸入監聽
  dom.warmupInput.addEventListener('input', () => {
    const target = WARMUP_WORDS[state.lang] || 'hello';
    const val = dom.warmupInput.value.trim();
    if (val.toLowerCase() === target.toLowerCase()) {
      passWarmup();
    } else if (val.length >= target.length) {
      dom.warmupFeedback.textContent = `目前輸入「${val}」，請確認系統輸入法是否已切換為${Texts.getLanguageLabel(state.lang)}再試一次。`;
    }
  });

  dom.skipWarmupBtn.addEventListener('click', passWarmup);

  // ======================== 歷史紀錄與三維排行榜 ========================
  async function renderHistoryView() {
    const filter = dom.historyLangFilter.value;
    const rows = await Storage.getHistory(filter);

    dom.statTotalSessions.textContent = String(rows.length);
    if (rows.length === 0) {
      dom.statBestSpeed.textContent = '0';
      dom.statAvgSpeed.textContent = '0';
      dom.statAvgAcc.textContent = '0%';
      dom.historyTableBody.innerHTML = '';
      dom.historyEmptyState.classList.remove('hidden');
      return;
    }

    dom.historyEmptyState.classList.add('hidden');
    const speeds = rows.map((r) => (isChineseLang(r.language) ? r.cpm : r.wpm));
    const qualifiedSpeeds = rows
      .filter((r) => r.accuracy >= 80)
      .map((r) => (isChineseLang(r.language) ? r.cpm : r.wpm));

    const best = qualifiedSpeeds.length > 0 ? Math.max(...qualifiedSpeeds) : 0;
    const avgSpeed = Math.round(speeds.reduce((a, b) => a + b, 0) / speeds.length);
    const avgAcc = (rows.reduce((a, b) => a + Number(b.accuracy), 0) / rows.length).toFixed(1);

    dom.statBestSpeed.textContent = best > 0 ? String(best) : '-';
    dom.statAvgSpeed.textContent = String(avgSpeed);
    dom.statAvgAcc.textContent = `${avgAcc}%`;

    dom.historyTableBody.innerHTML = rows
      .map((r) => {
        const speedText = isChineseLang(r.language) ? `${r.cpm} 字/分` : `${r.wpm} WPM`;
        const missText = r.missingChars ? ` / 漏 ${r.missingChars}` : '';
        return `
          <tr>
            <td>${escapeHtml(formatDateShort(r.createdAt))}</td>
            <td>
              <span class="pill-tag">${escapeHtml(Texts.getLanguageLabel(r.language))}</span>
              ${escapeHtml(Texts.getCategoryLabel(r.language, r.category))}
            </td>
            <td><span class="grade-chip ${escapeHtml(r.gradeTone || 'muted')}">${escapeHtml(r.grade || '-')}</span></td>
            <td class="mono">${escapeHtml(speedText)}</td>
            <td class="mono">${Number(r.accuracy).toFixed(1)}%</td>
            <td>${r.correctChars} / 錯 ${r.errorChars}${escapeHtml(missText)}</td>
          </tr>
        `;
      })
      .join('');
  }

  async function renderLeaderboardView() {
    const lang = state.leaderboardLang;
    const board = state.leaderboardBoard;
    const rows = await Storage.getLeaderboard(lang, board);

    const medals = ['🥇', '🥈', '🥉'];
    dom.leaderboardTableBody.innerHTML = rows
      .map((r, idx) => {
        const rankLabel = medals[idx] || `#${idx + 1}`;
        const speedText = isChineseLang(lang) ? `${r.cpm} 字/分` : `${r.wpm} WPM`;
        const extraCol = board === 'diligence'
          ? `<strong>${r.sessions || 1} 次</strong>`
          : `<span class="grade-chip ${escapeHtml(r.gradeTone || 'muted')}">${escapeHtml(r.grade || '-')}</span>`;
        const youBadge = r.isYou ? '<span class="pill-tag you">你</span>' : '';
        return `
          <tr class="${r.isYou ? 'highlight-row' : ''}">
            <td class="mono">${rankLabel}</td>
            <td><strong>${escapeHtml(r.displayName)}</strong>${youBadge}</td>
            <td class="mono">${escapeHtml(speedText)}</td>
            <td class="mono">${Number(r.accuracy).toFixed(1)}%</td>
            <td>${extraCol}</td>
            <td>${escapeHtml(formatDateShort(r.createdAt))}</td>
          </tr>
        `;
      })
      .join('');
  }

  // ======================== 第二階段：課堂測評與教師後台 ========================
  function updateActiveAssignmentBanner() {
    if (!state.activeAssignment) {
      dom.activeAssignmentBanner.classList.add('hidden');
      dom.practiceControlBar.classList.remove('hidden');
      dom.customTextBtn.classList.remove('hidden');
      dom.nextPassageBtn.classList.remove('hidden');
      return;
    }
    const { assignment, studentName, studentNo, attemptsUsed } = state.activeAssignment;
    dom.activeAssignmentBanner.classList.remove('hidden');
    dom.practiceControlBar.classList.add('hidden');
    dom.passagePickerPanel.classList.add('hidden');
    dom.togglePickerBtn.classList.add('hidden');
    dom.customTextBtn.classList.add('hidden');
    dom.nextPassageBtn.classList.add('hidden');

    const nextAttempt = Math.min(assignment.max_attempts, attemptsUsed + 1);
    const noText = studentNo ? `（${studentNo}）` : '';
    const pinyinHintText = isChineseLang(assignment.language)
      ? ` · ${assignment.allow_pinyin !== false ? '拼音提示：開' : '拼音提示：關'}`
      : '';
    dom.bannerCodeTag.textContent = `代碼 ${assignment.code}`;
    dom.bannerAssignmentTitle.textContent = `${assignment.title} · ${assignment.class_name}`;
    dom.bannerStudentMeta.textContent = `學生：${studentName}${noText} · 已提交 ${attemptsUsed} / ${assignment.max_attempts} 次（本輪第 ${nextAttempt} 次）${pinyinHintText}`;
  }

  function enterAssignmentMode(assignment, studentName, studentNo, className, attemptsUsed) {
    state.activeAssignment = { assignment, studentName, studentNo, className, attemptsUsed };
    state.lang = assignment.language;
    state.mode = assignment.mode;
    state.duration = assignment.duration_seconds || 60;
    state.passage = {
      id: 'asgn-' + assignment.id,
      title: assignment.title,
      content: assignment.content,
    };
    state.targetText = assignment.content;
    state.warmupPassed[state.lang] = false;

    updateActiveAssignmentBanner();
    applyPrefs();
    switchView('practice');
    resetSessionState();
  }

  function exitAssignmentMode() {
    state.activeAssignment = null;
    updateActiveAssignmentBanner();
    renderCategories();
    loadPassage(false);
  }

  function populateTemplatePicker() {
    const lang = dom.asgnLangSelect.value;
    const select = dom.asgnTemplatePicker;
    select.innerHTML = '<option value="">✨ 快速套用內建詩詞 / 範文...</option>';

    const cats = Texts.getCategories(lang);
    cats.forEach((cat) => {
      const items = Texts.getPassagesByCategory(lang, cat.id);
      if (items.length > 0) {
        items.forEach((item) => {
          const opt = document.createElement('option');
          opt.value = JSON.stringify({ title: item.title, content: item.content });
          opt.textContent = `[${cat.label}] ${item.title} (${item.content.length}字)`;
          select.appendChild(opt);
        });
      } else {
        const sample = Texts.getPassage(lang, cat.id, null);
        const opt = document.createElement('option');
        opt.value = JSON.stringify({ title: sample.title, content: sample.content });
        opt.textContent = `[${cat.label}] 隨機產生一份題目`;
        select.appendChild(opt);
      }
    });
  }

  function getGradePresetLabel(preset) {
    if (preset === 'friendly') return '初學友善';
    if (preset === 'pro') return '進階挑戰';
    return '標準';
  }

  function getTeacherAvailableClasses() {
    const user = Storage.getUser();
    if (!user) return [];
    if (user.role === 'teacher') {
      return (user.managedClasses || []).slice();
    }
    // 管理員：彙整所有任務與學生名單中出現過的班級
    const set = new Set();
    state.teacherStudentsCache.forEach((s) => { if (s.className && s.className !== '未分班') set.add(s.className); });
    state.teacherAssignmentsCache.forEach((a) => { if (a.class_name) set.add(a.class_name); });
    state.teacherMindmapTasksCache.forEach((t) => { if (t.class_name) set.add(t.class_name); });
    return Array.from(set).sort();
  }

  function renderTeacherClassFilter(classes) {
    if (state.teacherSelectedClass !== 'all' && !classes.includes(state.teacherSelectedClass)) {
      state.teacherSelectedClass = 'all';
    }
    dom.teacherClassFilter.innerHTML = '';
    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'seg-btn' + (state.teacherSelectedClass === 'all' ? ' active' : '');
    allBtn.dataset.cls = 'all';
    allBtn.textContent = Storage.getUser().role === 'admin' ? '全部班級' : '全部任教班級';
    dom.teacherClassFilter.appendChild(allBtn);

    classes.forEach((cls) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seg-btn' + (state.teacherSelectedClass === cls ? ' active' : '');
      btn.dataset.cls = cls;
      btn.textContent = cls;
      dom.teacherClassFilter.appendChild(btn);
    });
  }

  function paintTeacherFilteredContent() {
    const selected = state.teacherSelectedClass;
    const allAsgns = state.teacherAssignmentsCache;
    const allMmTasks = state.teacherMindmapTasksCache;
    const allStudents = state.teacherStudentsCache;

    const visibleAsgns = selected === 'all'
      ? allAsgns
      : allAsgns.filter((a) => a.class_name === selected);
    const visibleMmTasks = selected === 'all'
      ? allMmTasks
      : allMmTasks.filter((t) => t.class_name === selected);
    const visibleStudents = selected === 'all'
      ? allStudents
      : allStudents.filter((s) => s.className === selected);

    const activeAsgnCount = visibleAsgns.filter((a) => a.is_active && (!a.expires_at || Date.now() <= new Date(a.expires_at).getTime())).length;
    const activeMmCount = visibleMmTasks.filter((t) => t.is_active && (!t.expires_at || Date.now() <= new Date(t.expires_at).getTime())).length;
    const totalSubs = visibleAsgns.reduce((acc, a) => acc + (a.submissions ? a.submissions.length : 0), 0)
      + visibleMmTasks.reduce((acc, t) => acc + (t.submittedCount || 0), 0);

    dom.tStatAssignments.textContent = String(visibleAsgns.length + visibleMmTasks.length);
    dom.tStatActive.textContent = String(activeAsgnCount + activeMmCount);
    dom.tStatSubmissions.textContent = String(totalSubs);
    dom.tStatStorageMode.textContent = `${visibleStudents.length} 人`;

    dom.teacherAssignmentsSection.classList.toggle('hidden', state.teacherSubTab !== 'assignments');
    dom.teacherMindmapsSection.classList.toggle('hidden', state.teacherSubTab !== 'mindmaps');
    dom.teacherRosterSection.classList.toggle('hidden', state.teacherSubTab !== 'roster');

    // 渲染任務清單
    if (visibleAsgns.length === 0) {
      dom.teacherAssignmentList.innerHTML = '';
      dom.teacherEmptyState.classList.remove('hidden');
    } else {
      dom.teacherEmptyState.classList.add('hidden');
      dom.teacherAssignmentList.innerHTML = visibleAsgns
        .map((a) => {
          const isExpired = a.expires_at && Date.now() > new Date(a.expires_at).getTime();
          const statusTag = !a.is_active
            ? '<span class="grade-chip muted">已暫停</span>'
            : isExpired
              ? '<span class="grade-chip danger">已過期</span>'
              : '<span class="grade-chip green">開放中</span>';
          const unit = a.language === 'en' ? 'WPM' : '字/分';
          const modeLabel = a.mode === 'time' ? `限時 ${formatDurationLabel(a.duration_seconds)}` : '整篇完成';
          const expLabel = a.expires_at ? `截止 ${formatDateShort(a.expires_at)}` : '永久有效';
          const pinyinTag = isChineseLang(a.language)
            ? `<span>${a.allow_pinyin !== false ? '拼音提示：開' : '拼音提示：關'}</span>`
            : '';
          const leaveCount = (a.leaves || []).length;
          const classStudentTotal = allStudents.filter((s) => s.className === a.class_name).length;
          const completionText = classStudentTotal > 0
            ? `${a.uniqueStudents} / ${classStudentTotal} 人`
            : `${a.uniqueStudents} 人`;

          return `
            <article class="asgn-card" data-asgn-id="${escapeHtml(a.id)}">
              <div class="asgn-card-top">
                <div>
                  <div class="asgn-title-row">
                    <span class="asgn-code-pill">代碼 ${escapeHtml(a.code)}</span>
                    ${statusTag}
                    <span class="pill-tag">${escapeHtml(a.class_name)}</span>
                    <h3 class="asgn-title">${escapeHtml(a.title)}</h3>
                  </div>
                  <div class="asgn-meta">
                    <span>${escapeHtml(Texts.getLanguageLabel(a.language))} · ${escapeHtml(modeLabel)} · ${a.content.length} 字</span>
                    <span>最多 ${a.max_attempts} 次（取最高分）</span>
                    <span>標準：${escapeHtml(getGradePresetLabel(a.grade_preset))}</span>
                    ${pinyinTag}
                    <span>${escapeHtml(expLabel)}</span>
                    ${leaveCount > 0 ? `<span>請假補測：${leaveCount} 人</span>` : ''}
                  </div>
                </div>
              </div>
              <div class="asgn-stats-row">
                <div class="asgn-kpis">
                  <span>已繳交：<strong>${completionText}</strong>（共 ${a.submissions.length} 筆）</span>
                  <span>平均速度：<strong>${a.avgSpeed} ${unit}</strong></span>
                  <span>平均準確率：<strong>${a.avgAcc}%</strong></span>
                </div>
                <div class="asgn-actions">
                  <button type="button" class="ghost-btn accent-ghost" data-act="detail" data-id="${escapeHtml(a.id)}">📊 成績 / 請假</button>
                  <button type="button" class="ghost-btn" data-act="link" data-code="${escapeHtml(a.code)}">🔗 複製連結</button>
                  <button type="button" class="ghost-btn" data-act="csv" data-id="${escapeHtml(a.id)}">⬇ Excel</button>
                  <button type="button" class="ghost-btn" data-act="toggle" data-id="${escapeHtml(a.id)}">${a.is_active ? '暫停' : '重開'}</button>
                  <button type="button" class="ghost-btn danger-ghost" data-act="delete" data-id="${escapeHtml(a.id)}">刪除</button>
                </div>
              </div>
            </article>
          `;
        })
        .join('');
    }

    // 渲染腦圖任務清單
    if (visibleMmTasks.length === 0) {
      dom.teacherMindmapList.innerHTML = '';
      dom.teacherMindmapEmpty.classList.remove('hidden');
    } else {
      dom.teacherMindmapEmpty.classList.add('hidden');
      dom.teacherMindmapList.innerHTML = visibleMmTasks
        .map((t) => {
          const isExpired = t.expires_at && Date.now() > new Date(t.expires_at).getTime();
          const statusTag = !t.is_active
            ? '<span class="grade-chip muted">已暫停</span>'
            : isExpired
              ? '<span class="grade-chip danger">已過期</span>'
              : '<span class="grade-chip green">開放中</span>';
          const expLabel = t.expires_at ? `截止 ${formatDateShort(t.expires_at)}` : '永久有效';
          const classStudentTotal = allStudents.filter((s) => s.className === t.class_name).length;
          const completionText = classStudentTotal > 0
            ? `${t.submittedCount} / ${classStudentTotal} 人`
            : `${t.submittedCount} 人`;
          const rootText = (t.template_data && t.template_data.text) || t.title;

          return `
            <article class="asgn-card" data-mm-id="${escapeHtml(t.id)}">
              <div class="asgn-card-top">
                <div>
                  <div class="asgn-title-row">
                    <span class="asgn-code-pill">代碼 ${escapeHtml(t.code)}</span>
                    ${statusTag}
                    <span class="pill-tag">${escapeHtml(t.class_name)}</span>
                    <h3 class="asgn-title">🧠 ${escapeHtml(t.title)}</h3>
                  </div>
                  <div class="asgn-meta">
                    <span>中心主題：${escapeHtml(rootText)}</span>
                    ${t.description ? `<span>說明：${escapeHtml(t.description)}</span>` : ''}
                    <span>${escapeHtml(expLabel)}</span>
                  </div>
                </div>
              </div>
              <div class="asgn-stats-row">
                <div class="asgn-kpis">
                  <span>已繳交：<strong>${completionText}</strong></span>
                  <span>已批改：<strong>${t.gradedCount || 0} / ${t.submittedCount || 0} 份</strong></span>
                </div>
                <div class="asgn-actions">
                  <button type="button" class="ghost-btn accent-ghost" data-mm-act="detail" data-id="${escapeHtml(t.id)}">👁️ 批改作品</button>
                  <button type="button" class="ghost-btn" data-mm-act="link" data-code="${escapeHtml(t.code)}">🔗 複製連結</button>
                  <button type="button" class="ghost-btn" data-mm-act="csv" data-id="${escapeHtml(t.id)}">⬇ Excel</button>
                  <button type="button" class="ghost-btn" data-mm-act="toggle" data-id="${escapeHtml(t.id)}">${t.is_active ? '暫停' : '重開'}</button>
                  <button type="button" class="ghost-btn danger-ghost" data-mm-act="delete" data-id="${escapeHtml(t.id)}">刪除</button>
                </div>
              </div>
            </article>
          `;
        })
        .join('');
    }

    // 渲染任教班級學生名單
    dom.teacherRosterEmpty.classList.toggle('hidden', visibleStudents.length > 0);
    dom.teacherRosterBody.innerHTML = visibleStudents
      .map((s) => `
        <tr>
          <td><span class="pill-tag">${escapeHtml(s.className)}</span></td>
          <td class="mono">${escapeHtml(s.studentNo || '-')}</td>
          <td><strong>${escapeHtml(s.displayName)}</strong></td>
          <td class="mono">${escapeHtml(s.account)}</td>
          <td class="mono">${s.sessions} 次</td>
          <td class="mono">${s.bestSpeed > 0 ? s.bestSpeed : '-'}</td>
          <td class="mono">${s.sessions > 0 ? s.avgAcc + '%' : '-'}</td>
        </tr>
      `)
      .join('');
  }

  async function renderTeacherView() {
    const user = Storage.getUser();
    if (!user || (user.role !== 'teacher' && user.role !== 'admin')) return;

    const isTeacherNoClasses = user.role === 'teacher' && (!user.managedClasses || user.managedClasses.length === 0);
    dom.teacherLoginNotice.classList.toggle('hidden', !isTeacherNoClasses);
    dom.openCreateAssignmentBtn.disabled = isTeacherNoClasses;
    dom.openCreateMindmapBtn.disabled = isTeacherNoClasses;
    dom.teacherClassToolbar.classList.toggle('hidden', isTeacherNoClasses);

    if (isTeacherNoClasses) {
      dom.teacherBackendHint.textContent = '目前尚未指派任教班級。';
      dom.tStatAssignments.textContent = '0';
      dom.tStatActive.textContent = '0';
      dom.tStatSubmissions.textContent = '0';
      dom.tStatStorageMode.textContent = '0 人';
      dom.teacherLoadingBox.classList.add('hidden');
      dom.teacherAssignmentList.innerHTML = '';
      dom.teacherEmptyState.classList.add('hidden');
      dom.teacherMindmapsSection.classList.add('hidden');
      dom.teacherRosterSection.classList.add('hidden');
      return;
    }

    dom.teacherBackendHint.textContent = user.role === 'admin'
      ? '檢視與管理全校各班級的打字測評、腦圖任務、學生名單與成績匯出。'
      : `負責班級：${user.managedClasses.join('、')} · 可針對指定班級派發打字測評與腦圖任務、批改作品與匯出成績。`;

    // 立即顯示漏斗等待動畫並反饋按鈕狀態，避免老師在網路載入期間誤以為沒有點到或當機
    dom.teacherLoadingBox.classList.remove('hidden');
    dom.teacherAssignmentsSection.classList.add('hidden');
    dom.teacherMindmapsSection.classList.add('hidden');
    dom.teacherRosterSection.classList.add('hidden');
    dom.teacherEmptyState.classList.add('hidden');
    dom.teacherRefreshBtn.disabled = true;
    dom.teacherRefreshBtn.textContent = '⏳ 載入中...';

    try {
      const [list, mmTasks, students] = await Promise.all([
        Storage.listTeacherAssignments(),
        Storage.listTeacherMindmapTasks(),
        Storage.listClassStudents(user.role === 'teacher' ? user.managedClasses : []),
      ]);
      // 老師端僅顯示負責班級的任務
      state.teacherAssignmentsCache = user.role === 'teacher'
        ? list.filter((a) => user.managedClasses.includes(a.class_name))
        : list;
      state.teacherMindmapTasksCache = user.role === 'teacher'
        ? mmTasks.filter((t) => user.managedClasses.includes(t.class_name))
        : mmTasks;
      state.teacherStudentsCache = students;

      dom.teacherLoadingBox.classList.add('hidden');
      renderTeacherClassFilter(getTeacherAvailableClasses());
      paintTeacherFilteredContent();
    } catch (err) {
      dom.teacherLoadingBox.classList.add('hidden');
      dom.teacherAssignmentsSection.classList.remove('hidden');
      dom.teacherAssignmentList.innerHTML = `<div class="info-banner">暫時無法載入任務清單，請稍後重新整理再試。</div>`;
    } finally {
      dom.teacherRefreshBtn.disabled = false;
      dom.teacherRefreshBtn.textContent = '↻ 重新整理';
    }
  }

  function buildStudentShareLink(code) {
    const base = window.location.href.split('?')[0].split('#')[0];
    return `${base}?code=${encodeURIComponent(code)}`;
  }

  async function copyTextFeedback(btn, text, doneLabel) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    const orig = btn.textContent;
    btn.textContent = doneLabel || '✓ 已複製';
    window.setTimeout(() => { btn.textContent = orig; }, 1600);
  }

  function openAssignmentDetail(asgnId) {
    const asgn = state.teacherAssignmentsCache.find((a) => String(a.id) === String(asgnId));
    if (!asgn) return;
    state.detailAssignmentId = asgn.id;

    dom.detailAsgnBadge.textContent = `${asgn.class_name} · ${Texts.getLanguageLabel(asgn.language)} · 最多 ${asgn.max_attempts} 次`;
    dom.detailAsgnTitle.textContent = asgn.title;
    dom.detailBigCode.textContent = asgn.code;

    const subs = asgn.submissions || [];
    const unit = asgn.language === 'en' ? 'WPM' : '字/分';
    dom.detailSubCount.textContent = String(subs.length);
    dom.detailSubmissionsEmpty.classList.toggle('hidden', subs.length > 0);

    dom.detailSubmissionsBody.innerHTML = subs
      .map((s) => {
        const tone = s.grade === 'S' ? 'gold' : s.grade === 'A' ? 'green' : s.grade === 'B' ? 'blue' : s.grade === '待加強' ? 'danger' : 'muted';
        const speed = asgn.language === 'en' ? s.wpm : s.cpm;
        const cheatBadge = s.anti_cheat_passed ? '<span style="color:var(--correct)">✓ 正常</span>' : '<span style="color:var(--error)">⚠️ 曾攔截</span>';
        return `
          <tr>
            <td class="mono">${escapeHtml(s.student_no || '-')}</td>
            <td><strong>${escapeHtml(s.student_name)}</strong></td>
            <td class="mono">第 ${s.attempt_number} 次</td>
            <td><span class="grade-chip ${tone}">${escapeHtml(s.grade)}</span></td>
            <td class="mono">${speed} ${unit}</td>
            <td class="mono">${Number(s.accuracy).toFixed(1)}%</td>
            <td>${cheatBadge}</td>
            <td>${escapeHtml(formatDateShort(s.created_at))}</td>
            <td><button type="button" class="ghost-btn danger-ghost tiny-btn" data-del-sub="${escapeHtml(s.id)}">刪除重測</button></td>
          </tr>
        `;
      })
      .join('');

    const leaves = asgn.leaves || [];
    const leaveNames = new Set(leaves.map((l) => l.student_name.toLowerCase()));

    // 計算同班尚未繳交名單
    const classRoster = state.teacherStudentsCache.filter((s) => s.className === asgn.class_name);
    const submittedIds = new Set(subs.map((s) => s.student_user_id).filter(Boolean));
    const submittedNames = new Set(subs.map((s) => s.student_name.toLowerCase()));
    const unsubmitted = classRoster.filter(
      (s) => !submittedIds.has(s.id) && !submittedNames.has(s.displayName.toLowerCase())
    );

    dom.detailUnsubmittedSection.classList.toggle('hidden', classRoster.length === 0);
    dom.detailUnsubCount.textContent = String(unsubmitted.length);
    if (unsubmitted.length === 0) {
      dom.detailUnsubmittedList.textContent = '🎉 本班學生已全員完成繳交！';
    } else {
      dom.detailUnsubmittedList.innerHTML = unsubmitted
        .map((s) => {
          const noPrefix = s.studentNo ? `${escapeHtml(s.studentNo)} ` : '';
          const alreadyLeave = leaveNames.has(s.displayName.toLowerCase());
          const actionBtn = alreadyLeave
            ? '<span style="color:var(--correct);font-weight:700;">已請假</span>'
            : `<button type="button" data-quick-leave="${escapeHtml(s.displayName)}">+請假</button>`;
          return `<span class="unsub-chip">${noPrefix}${escapeHtml(s.displayName)} ${actionBtn}</span>`;
        })
        .join('');
    }

    if (leaves.length === 0) {
      dom.detailLeavesList.textContent = '目前沒有登記請假補測名單。';
    } else {
      dom.detailLeavesList.innerHTML = leaves
        .map((l) => {
          const reason = l.reason ? `（${escapeHtml(l.reason)}）` : '';
          return `<span class="leave-chip">${escapeHtml(l.student_name)}${reason}<button type="button" title="移除" data-del-leave="${escapeHtml(l.id)}">×</button></span>`;
        })
        .join('');
    }

    dom.assignmentDetailModal.classList.remove('hidden');
  }

  // ======================== 管理員帳號與權限後台 ========================
  async function renderAdminView() {
    const user = Storage.getUser();
    if (!user || user.role !== 'admin') return;

    try {
      const list = await Storage.listAllProfiles();
      state.adminUsersCache = list;

      // 清理已不存在於清單中的勾選 ID
      const validIdSet = new Set(list.map((u) => String(u.id)));
      Array.from(state.adminSelectedUserIds).forEach((id) => {
        if (!validIdSet.has(String(id))) state.adminSelectedUserIds.delete(id);
      });

      dom.aStatTotal.textContent = String(list.length);
      dom.aStatAdmins.textContent = String(list.filter((u) => u.role === 'admin').length);
      dom.aStatTeachers.textContent = String(list.filter((u) => u.role === 'teacher').length);
      dom.aStatStudents.textContent = String(list.filter((u) => u.role === 'student').length);

      populateAdminClassFilter(list);
      filterAndPaintAdminTable();
    } catch (err) {
      dom.adminUsersTableBody.innerHTML = `<tr><td colspan="8">暫時無法載入帳號列表，請稍後重新整理再試。</td></tr>`;
    }
  }

  function populateAdminClassFilter(list) {
    const prev = dom.adminClassFilter.value || 'all';
    const set = new Set();
    list.forEach((u) => {
      if (u.role === 'teacher' && Array.isArray(u.managed_classes)) {
        u.managed_classes.forEach((c) => { if (c) set.add(c); });
      } else if (u.class_name) {
        set.add(u.class_name);
      }
    });
    const sorted = Array.from(set).sort();
    dom.adminClassFilter.innerHTML = '<option value="all">全部班級</option>';
    sorted.forEach((cls) => {
      const opt = document.createElement('option');
      opt.value = cls;
      opt.textContent = cls;
      dom.adminClassFilter.appendChild(opt);
    });
    const noneOpt = document.createElement('option');
    noneOpt.value = '__none__';
    noneOpt.textContent = '未分班';
    dom.adminClassFilter.appendChild(noneOpt);

    if (Array.from(dom.adminClassFilter.options).some((o) => o.value === prev)) {
      dom.adminClassFilter.value = prev;
    }
  }

  function updateAdminBulkBarUI() {
    const count = state.adminSelectedUserIds.size;
    dom.adminBulkActionBar.classList.toggle('hidden', count === 0);
    dom.adminSelectedCount.textContent = `已勾選 ${count} 個帳號`;

    const me = Storage.getUser();
    const selectableVisible = state.adminFilteredUsers.filter((u) => !(me && String(u.id) === String(me.id)));
    const allVisibleSelected =
      selectableVisible.length > 0 &&
      selectableVisible.every((u) => state.adminSelectedUserIds.has(String(u.id)));
    dom.adminSelectAllCheckbox.checked = allVisibleSelected;
  }

  function getAllSchoolClassesCatalog() {
    const set = new Set(DEFAULT_SCHOOL_CLASSES);
    state.adminUsersCache.forEach((u) => {
      if (Array.isArray(u.managed_classes)) {
        u.managed_classes.forEach((c) => { if (c) set.add(c); });
      }
      if (u.class_name && u.role === 'student') {
        set.add(u.class_name);
      }
    });
    state.pickClassesSelected.forEach((c) => { if (c) set.add(c); });
    return Array.from(set);
  }

  function renderTeacherClassCheckboxes(containerEl, selectedSet, onChange) {
    const catalog = getAllSchoolClassesCatalog();
    containerEl.innerHTML = '';
    catalog.forEach((cls) => {
      const checked = selectedSet.has(cls);
      const label = document.createElement('label');
      label.className = 'class-check-pill' + (checked ? ' checked' : '');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = cls;
      input.checked = checked;
      input.addEventListener('change', () => {
        if (input.checked) selectedSet.add(cls);
        else selectedSet.delete(cls);
        label.classList.toggle('checked', input.checked);
        if (onChange) onChange();
      });
      label.appendChild(input);
      label.appendChild(document.createTextNode(cls));
      containerEl.appendChild(label);
    });
  }

  function renderPickClassesModalGroups() {
    const catalog = getAllSchoolClassesCatalog();
    const groups = new Map();
    catalog.forEach((cls) => {
      const m = cls.match(/^(P[1-6])/i);
      const key = m ? m[1].toUpperCase() : '其他班級';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(cls);
    });

    const gradeTitles = { P1: '小一 P1', P2: '小二 P2', P3: '小三 P3', P4: '小四 P4', P5: '小五 P5', P6: '小六 P6' };
    dom.pickClassesGroups.innerHTML = '';

    groups.forEach((clsList, key) => {
      const row = document.createElement('div');
      row.className = 'grade-group-row';

      const left = document.createElement('div');
      left.className = 'grade-group-label';
      left.textContent = gradeTitles[key] || key;

      const pillsWrap = document.createElement('div');
      pillsWrap.className = 'grade-group-pills';

      clsList.forEach((cls) => {
        const checked = state.pickClassesSelected.has(cls);
        const label = document.createElement('label');
        label.className = 'class-check-pill' + (checked ? ' checked' : '');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.value = cls;
        input.checked = checked;
        input.addEventListener('change', () => {
          if (input.checked) state.pickClassesSelected.add(cls);
          else state.pickClassesSelected.delete(cls);
          label.classList.toggle('checked', input.checked);
          dom.pickClassesCountBadge.textContent = `已勾選 ${state.pickClassesSelected.size} 班`;
        });
        label.appendChild(input);
        label.appendChild(document.createTextNode(cls));
        pillsWrap.appendChild(label);
      });

      const toggleGradeBtn = document.createElement('button');
      toggleGradeBtn.type = 'button';
      toggleGradeBtn.className = 'ghost-btn tiny-btn';
      const allChecked = clsList.every((c) => state.pickClassesSelected.has(c));
      toggleGradeBtn.textContent = allChecked ? '取消本級' : '全選本級';
      toggleGradeBtn.addEventListener('click', () => {
        const shouldSelect = !clsList.every((c) => state.pickClassesSelected.has(c));
        clsList.forEach((c) => {
          if (shouldSelect) state.pickClassesSelected.add(c);
          else state.pickClassesSelected.delete(c);
        });
        renderPickClassesModalGroups();
      });

      row.appendChild(left);
      row.appendChild(pillsWrap);
      row.appendChild(toggleGradeBtn);
      dom.pickClassesGroups.appendChild(row);
    });

    dom.pickClassesCountBadge.textContent = `已勾選 ${state.pickClassesSelected.size} 班`;
  }

  function openPickClassesModal(userId) {
    const u = state.adminUsersCache.find((x) => String(x.id) === String(userId));
    if (!u) return;
    state.pickClassesTargetUserId = u.id;
    const currentList = Array.isArray(u.managed_classes) && u.managed_classes.length
      ? u.managed_classes
      : Storage.parseClassList(u.class_name || '');
    state.pickClassesSelected = new Set(currentList);

    dom.pickClassesTeacherBadge.textContent = `老師：${u.display_name || u.email}`;
    dom.pickCustomClassInput.value = '';
    renderPickClassesModalGroups();
    dom.pickClassesModal.classList.remove('hidden');
  }

  function formatLastLoginCell(iso) {
    if (!iso) {
      return '<span class="grade-chip muted">尚未登入</span>';
    }
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) {
      return '<span class="grade-chip muted">尚未登入</span>';
    }
    const exact = formatDateShort(iso);
    const diffMs = Date.now() - d.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    let rel = '';
    if (diffMin < 5) rel = '剛剛';
    else if (diffMin < 60) rel = `${diffMin} 分鐘前`;
    else if (diffMin < 1440) rel = `${Math.floor(diffMin / 60)} 小時前`;
    else rel = `${Math.floor(diffMin / 1440)} 天前`;
    return `<div class="login-time-cell"><span class="mono">${escapeHtml(exact)}</span><span class="login-time-rel">${escapeHtml(rel)}</span></div>`;
  }

  function filterAndPaintAdminTable() {
    const me = Storage.getUser();
    const q = (dom.adminSearchInput.value || '').trim().toLowerCase();
    const roleFilter = dom.adminRoleFilter.value;
    const classFilter = dom.adminClassFilter.value;
    const sortMode = dom.adminSortSelect ? dom.adminSortSelect.value : 'created';

    let filtered = state.adminUsersCache.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (sortMode === 'never_login' && u.last_login_at) return false;
      if (classFilter !== 'all') {
        const userClasses = u.role === 'teacher' && Array.isArray(u.managed_classes) && u.managed_classes.length
          ? u.managed_classes
          : (u.class_name ? [u.class_name] : []);
        if (classFilter === '__none__') {
          if (userClasses.length > 0) return false;
        } else if (!userClasses.includes(classFilter)) {
          return false;
        }
      }
      if (!q) return true;
      const hay = `${u.display_name || ''} ${u.email || ''} ${u.class_name || ''} ${(u.managed_classes || []).join(' ')} ${u.student_no || ''}`.toLowerCase();
      return hay.includes(q);
    });

    if (sortMode === 'last_login') {
      filtered = filtered.slice().sort((a, b) => {
        const ta = a.last_login_at ? new Date(a.last_login_at).getTime() : 0;
        const tb = b.last_login_at ? new Date(b.last_login_at).getTime() : 0;
        return tb - ta;
      });
    } else if (sortMode === 'class_no') {
      filtered = filtered.slice().sort((a, b) => {
        const ca = (a.class_name || 'ZZZ').localeCompare(b.class_name || 'ZZZ');
        if (ca !== 0) return ca;
        return (a.student_no || '').localeCompare(b.student_no || '', undefined, { numeric: true });
      });
    }

    state.adminFilteredUsers = filtered;
    dom.adminUsersEmpty.classList.toggle('hidden', filtered.length > 0);
    dom.adminUsersTableBody.innerHTML = filtered
      .map((u) => {
        const isSelf = me && String(u.id) === String(me.id);
        const active = u.is_active !== false;
        const checked = !isSelf && state.adminSelectedUserIds.has(String(u.id));
        const statusChip = active
          ? '<span class="grade-chip green">啟用中</span>'
          : '<span class="grade-chip danger">已停用</span>';
        const selfTag = isSelf ? '<span class="pill-tag you">目前帳號</span>' : '';

        const managedList = Array.isArray(u.managed_classes) && u.managed_classes.length
          ? u.managed_classes
          : (u.role === 'teacher' ? Storage.parseClassList(u.class_name || '') : []);

        const classCellHtml = u.role === 'teacher'
          ? `
            <div class="teacher-class-cell">
              ${managedList.length > 0
                ? managedList.map((c) => `<span class="pill-tag">${escapeHtml(c)}</span>`).join('')
                : '<span style="font-size:0.78rem;color:var(--text-muted)">尚未指派</span>'}
              <button type="button" class="ghost-btn accent-ghost tiny-btn" data-admin-act="pick-classes">🏫 勾選班級</button>
              <input type="hidden" data-field="className" value="${escapeHtml(managedList.join(', '))}" />
            </div>
          `
          : `<input type="text" class="admin-inline-input" data-field="className" value="${escapeHtml(u.class_name || '')}" placeholder="如 P3A" list="schoolClassDatalist" maxlength="24" />`;

        return `
          <tr data-user-id="${escapeHtml(u.id)}" class="${checked ? 'highlight-row' : ''}">
            <td class="col-check">
              <input type="checkbox" data-admin-select="${escapeHtml(u.id)}" ${checked ? 'checked' : ''} ${isSelf ? 'disabled title="不可批次操作目前登入的管理員"' : ''} />
            </td>
            <td>
              <strong>${escapeHtml(u.display_name || '未命名')}</strong>${selfTag}
              <span class="user-sub-email">${escapeHtml(u.email || u.id)}</span>
            </td>
            <td>
              <select class="select-input compact-select" data-field="role" ${isSelf ? 'disabled' : ''}>
                <option value="student" ${u.role === 'student' ? 'selected' : ''}>🎒 學生</option>
                <option value="teacher" ${u.role === 'teacher' ? 'selected' : ''}>👩‍🏫 老師</option>
                <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>👑 管理員</option>
              </select>
            </td>
            <td>${classCellHtml}</td>
            <td><input type="text" class="admin-inline-input narrow" data-field="studentNo" value="${escapeHtml(u.student_no || '')}" placeholder="座號" maxlength="16" /></td>
            <td>${formatLastLoginCell(u.last_login_at)}</td>
            <td>${statusChip}</td>
            <td>
              <div class="admin-row-actions">
                <button type="button" class="ghost-btn accent-ghost tiny-btn" data-admin-act="save">儲存</button>
                <button type="button" class="ghost-btn tiny-btn" data-admin-act="reset-pwd">🔑 改密</button>
                ${isSelf ? '' : `<button type="button" class="ghost-btn ${active ? 'danger-ghost' : ''} tiny-btn" data-admin-act="toggle" data-active="${active ? '1' : '0'}">${active ? '停用' : '啟用'}</button>`}
                ${isSelf ? '' : '<button type="button" class="ghost-btn danger-ghost tiny-btn" data-admin-act="delete">🗑️ 刪除</button>'}
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    updateAdminBulkBarUI();
  }

  function switchView(viewName) {
    const user = Storage.getUser();
    if (!user) {
      showAuthGate();
      return;
    }

    // 嚴格檢查前端角色路由權限
    if (viewName === 'admin' && user.role !== 'admin') viewName = 'practice';
    if (viewName === 'teacher' && user.role !== 'teacher' && user.role !== 'admin') viewName = 'practice';

    state.view = viewName;
    dom.navTabs.forEach((tab) => tab.classList.toggle('active', tab.dataset.view === viewName));
    Object.keys(dom.views).forEach((key) => dom.views[key].classList.toggle('active', key === viewName));

    if (viewName === 'history') renderHistoryView();
    else if (viewName === 'leaderboard') renderLeaderboardView();
    else if (viewName === 'teacher') renderTeacherView();
    else if (viewName === 'admin') renderAdminView();
    else if (viewName === 'mindmap') {
      ensureStudentMindmapEditor();
      window.setTimeout(() => { if (mmEditor) mmEditor.fitToView(); }, 40);
      renderStudentClassMindmapTasks();
    } else if (viewName === 'classroom') {
      dom.joinClassroomMessage.classList.add('hidden');
      if (user.role !== 'guest') {
        if (user.className) dom.joinClassInput.value = user.className;
        if (user.studentNo) dom.joinStudentNoInput.value = user.studentNo;
        if (user.displayName) dom.joinStudentNameInput.value = user.displayName;
      }
      window.setTimeout(() => dom.joinCodeInput.focus(), 40);
    } else showWarmupIfNeeded();
  }

  // ======================== 事件綁定 ========================
  dom.navTabs.forEach((tab) => tab.addEventListener('click', () => switchView(tab.dataset.view)));
  dom.brandHome.addEventListener('click', () => switchView('practice'));

  dom.langSelector.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.lang = btn.dataset.lang;
    state.pickerCollapsed = false;
    dom.passagePickerPanel.classList.add('hidden');
    dom.langSelector.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    applyPrefs();
    renderCategories();
    loadPassage(false);
  });

  dom.modeSelector.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    const rawMode = btn.dataset.mode;
    const isCustom = rawMode === 'custom-time';
    dom.modeSelector.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    dom.customDurationWrap.classList.toggle('hidden', !isCustom);

    if (isCustom) {
      state.mode = 'time';
      const mins = Math.max(1, Math.min(30, Math.round(Number(dom.customPracticeSecInput.value) || 3)));
      dom.customPracticeSecInput.value = String(mins);
      state.duration = mins * 60;
      resetSessionState();
      dom.customPracticeSecInput.focus();
      dom.customPracticeSecInput.select();
    } else {
      state.mode = rawMode;
      const mins = Number(btn.dataset.minutes) || 1;
      state.duration = rawMode === 'time' ? mins * 60 : 0;
      resetSessionState();
    }
  });

  function applyCustomPracticeDuration() {
    const mins = Math.max(1, Math.min(30, Math.round(Number(dom.customPracticeSecInput.value) || 1)));
    dom.customPracticeSecInput.value = String(mins);
    state.mode = 'time';
    state.duration = mins * 60;
    resetSessionState();
  }

  dom.customPracticeSecInput.addEventListener('change', applyCustomPracticeDuration);
  dom.customPracticeSecInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyCustomPracticeDuration();
    }
  });

  dom.assistSelector.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.prefs = Storage.savePrefs({ assistMode: btn.dataset.assist });
    applyPrefs();
    renderTargetSpans();
    updateTypingVisuals();
    focusTypingInput();
  });

  dom.pickerCollapseBtn.addEventListener('click', () => {
    state.pickerCollapsed = !state.pickerCollapsed;
    renderPassagePicker();
  });

  dom.togglePickerBtn.addEventListener('click', () => {
    if (dom.passagePickerPanel.classList.contains('hidden')) {
      dom.passagePickerPanel.classList.remove('hidden');
      state.pickerCollapsed = false;
    } else if (state.pickerCollapsed) {
      state.pickerCollapsed = false;
    } else {
      dom.passagePickerPanel.classList.add('hidden');
    }
    renderPassagePicker();
  });

  dom.nextPassageBtn.addEventListener('click', () => loadPassage(true));
  dom.restartBtn.addEventListener('click', () => resetSessionState());

  // 字體大小與鍵盤提示工具（位於打字卡片上方，點擊後自動保持輸入焦點）
  dom.fontDownBtn.addEventListener('click', () => {
    const next = Math.max(0.8, Number(((state.prefs.fontScale || 1) - 0.1).toFixed(2)));
    state.prefs = Storage.savePrefs({ fontScale: next });
    applyPrefs();
    updateTypingVisuals();
    focusTypingInput();
  });

  dom.fontUpBtn.addEventListener('click', () => {
    const next = Math.min(1.4, Number(((state.prefs.fontScale || 1) + 0.1).toFixed(2)));
    state.prefs = Storage.savePrefs({ fontScale: next });
    applyPrefs();
    updateTypingVisuals();
    focusTypingInput();
  });

  dom.warmupToggleBtn.addEventListener('click', () => {
    state.prefs = Storage.savePrefs({ warmupEnabled: !state.prefs.warmupEnabled });
    applyPrefs();
    if (!state.prefs.warmupEnabled) {
      dom.warmupOverlay.classList.add('hidden');
      focusTypingInput();
    } else if (!state.started) {
      state.warmupPassed[state.lang] = false;
      showWarmupIfNeeded();
    }
  });

  dom.themeToggleBtn.addEventListener('click', () => {
    state.prefs = Storage.savePrefs({ theme: state.prefs.theme === 'dark' ? 'light' : 'dark' });
    applyPrefs();
  });

  dom.soundToggleBtn.addEventListener('click', () => {
    state.prefs = Storage.savePrefs({ sound: !state.prefs.sound });
    applyPrefs();
    if (state.prefs.sound) Keyboard.playSound('key');
  });

  dom.keyboardToggleBtn.addEventListener('click', () => {
    state.prefs = Storage.savePrefs({ showKeyboard: !state.prefs.showKeyboard });
    applyPrefs();
    focusTypingInput();
  });

  // 結算彈窗與成績單圖片下載
  function closeResultModal() {
    dom.resultModal.classList.add('hidden');
  }
  dom.closeResultModal.addEventListener('click', closeResultModal);
  dom.resultRetryBtn.addEventListener('click', () => {
    closeResultModal();
    if (state.activeAssignment && state.activeAssignment.attemptsUsed >= state.activeAssignment.assignment.max_attempts) {
      alert('你已達到本次課堂測評的最大作答次數上限！');
      exitAssignmentMode();
      return;
    }
    resetSessionState();
  });
  dom.resultNextBtn.addEventListener('click', () => {
    closeResultModal();
    loadPassage(true);
  });

  dom.downloadCertBtn.addEventListener('click', () => {
    if (!state.lastCertPayload) return;
    const nameInput = dom.certNameInput.value.trim();
    if (nameInput) {
      state.lastCertPayload.displayName = nameInput;
    }
    Engine.downloadCertificate(state.lastCertPayload);
  });

  // 自訂文章彈窗（支援 .txt 匯入）
  function closeCustomModal() {
    dom.customTextModal.classList.add('hidden');
    focusTypingInput();
  }
  dom.customTextBtn.addEventListener('click', () => {
    dom.customTitleInput.value = '';
    dom.customContentInput.value = '';
    dom.customTxtFile.value = '';
    dom.customTextModal.classList.remove('hidden');
    dom.customTitleInput.focus();
  });
  dom.closeCustomModal.addEventListener('click', closeCustomModal);
  dom.cancelCustomModal.addEventListener('click', closeCustomModal);

  dom.customTxtFile.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      dom.customContentInput.value = String(reader.result || '').trim();
      if (!dom.customTitleInput.value.trim()) {
        dom.customTitleInput.value = file.name.replace(/\.txt$/i, '');
      }
    };
    reader.readAsText(file, 'utf-8');
  });

  dom.customTextForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = dom.customTitleInput.value.trim();
    const content = dom.customContentInput.value.trim();
    if (content.length < 10) {
      alert('請至少輸入 10 個字元以上再開始練習。');
      return;
    }
    const saved = Storage.saveCustomText({
      title: title || '自訂練習文本',
      content,
      language: state.lang,
    });
    dom.customTextModal.classList.add('hidden');
    loadPassage(false, saved);
  });

  // ======================== 首頁強制登入事件（僅保留登入，不開放自行註冊） ========================
  dom.gateAuthForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    dom.gateAuthMessage.classList.remove('hidden');
    dom.gateAuthMessage.textContent = '正在驗證登入...';
    dom.gateAuthSubmitBtn.disabled = true;

    try {
      const email = dom.gateEmailInput.value.trim();
      const password = dom.gatePasswordInput.value;
      await Storage.signIn(email, password);
      enterAuthenticatedApp();
    } catch (err) {
      dom.gateAuthMessage.textContent = '❌ ' + (err.message || '帳號或密碼錯誤，請再試一次');
    } finally {
      dom.gateAuthSubmitBtn.disabled = false;
    }
  });

  dom.guestPracticeBtn.addEventListener('click', () => {
    Storage.enterGuestMode();
    enterAuthenticatedApp('practice');
  });

  dom.guestClassroomBtn.addEventListener('click', () => {
    Storage.enterGuestMode();
    enterAuthenticatedApp('classroom');
  });

  dom.gateOfflineDemoBox.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-demo-role]');
    if (!btn) return;
    try {
      Storage.demoLogin(btn.dataset.demoRole);
      enterAuthenticatedApp();
    } catch (err) {
      alert(err.message);
    }
  });

  // ======================== 個人資料與登出彈窗 ========================
  function openAuthModal() {
    const user = Storage.getUser();
    if (!user) return;
    // 訪客點右上角「登入帳號」直接回到登入首頁
    if (user.role === 'guest') {
      Storage.signOut();
      state.activeAssignment = null;
      updateActiveAssignmentBanner();
      showAuthGate();
      return;
    }
    dom.profileRoleBadge.textContent = `目前角色：${getRoleEmoji(user.role)} ${Storage.getRoleLabel(user.role)}`;
    dom.loggedInEmail.textContent = user.email || user.displayName;
    dom.profileDisplayNameInput.value = user.displayName || '';
    const isStudent = user.role === 'student';
    dom.profileStudentMetaRow.classList.toggle('hidden', !isStudent);
    if (isStudent) {
      dom.profileClassInput.value = user.className || '未分班';
      dom.profileStudentNoInput.value = user.studentNo || '未設定';
    }
    dom.profileUpdateMessage.classList.add('hidden');
    dom.ownNewPwdInput.value = '';
    dom.ownConfirmPwdInput.value = '';
    dom.ownPwdMessage.classList.add('hidden');
    dom.authModal.classList.remove('hidden');
  }

  function closeAuthModal() {
    dom.authModal.classList.add('hidden');
    focusTypingInput();
  }

  dom.authOpenBtn.addEventListener('click', openAuthModal);
  dom.closeAuthModal.addEventListener('click', closeAuthModal);

  dom.profileUpdateForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    dom.profileUpdateMessage.classList.remove('hidden');
    dom.profileUpdateMessage.textContent = '正在儲存...';
    try {
      await Storage.updateOwnProfile({
        displayName: dom.profileDisplayNameInput.value,
      });
      updateAccountUI();
      dom.profileUpdateMessage.textContent = '✅ 個人資料已更新！';
      window.setTimeout(closeAuthModal, 600);
    } catch (err) {
      dom.profileUpdateMessage.textContent = '❌ 儲存失敗：' + (err.message || '請稍後再試');
    }
  });

  async function performLogout() {
    await Storage.signOut();
    dom.authModal.classList.add('hidden');
    dom.gatePasswordInput.value = '';
    state.activeAssignment = null;
    state.activeMindmapTask = null;
    state.teacherAssignmentsCache = [];
    state.teacherMindmapTasksCache = [];
    state.teacherStudentsCache = [];
    state.adminUsersCache = [];
    state.adminSelectedUserIds.clear();
    updateActiveAssignmentBanner();
    updateMindmapTaskBanner();
    showAuthGate();
  }

  dom.logoutBtn.addEventListener('click', performLogout);
  dom.topbarLogoutBtn.addEventListener('click', () => {
    if (confirm('確定要登出目前帳號嗎？')) {
      performLogout();
    }
  });

  // 自主修改登入密碼
  dom.changeOwnPwdForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const p1 = dom.ownNewPwdInput.value.trim();
    const p2 = dom.ownConfirmPwdInput.value.trim();
    dom.ownPwdMessage.classList.remove('hidden');

    if (p1.length < 6) {
      dom.ownPwdMessage.textContent = '❌ 新密碼至少需要 6 碼。';
      return;
    }
    if (p1 !== p2) {
      dom.ownPwdMessage.textContent = '❌ 兩次輸入的新密碼不一致，請重新確認。';
      return;
    }

    dom.submitOwnPwdBtn.disabled = true;
    dom.ownPwdMessage.textContent = '正在更新密碼...';
    try {
      await Storage.changeOwnPassword(p1);
      dom.ownNewPwdInput.value = '';
      dom.ownConfirmPwdInput.value = '';
      dom.ownPwdMessage.textContent = '✅ 密碼已更新成功！下次請使用新密碼登入。';
    } catch (err) {
      dom.ownPwdMessage.textContent = '❌ 更新失敗：' + (err.message || '請稍後再試');
    } finally {
      dom.submitOwnPwdBtn.disabled = false;
    }
  });

  // 管理員重設他人密碼彈窗
  function openAdminResetPwdModal(userId) {
    const u = state.adminUsersCache.find((x) => String(x.id) === String(userId));
    if (!u) return;
    state.resetPwdTargetUserId = u.id;
    dom.resetPwdTargetLabel.textContent = `帳號：${u.display_name || ''}（${u.email || ''}）`;
    dom.adminResetPwdInput.value = '';
    dom.adminResetPwdMessage.classList.add('hidden');
    dom.adminResetPwdModal.classList.remove('hidden');
    dom.adminResetPwdInput.focus();
  }

  function closeAdminResetPwdModal() {
    dom.adminResetPwdModal.classList.add('hidden');
  }

  dom.closeAdminResetPwdModal.addEventListener('click', closeAdminResetPwdModal);
  dom.cancelAdminResetPwdBtn.addEventListener('click', closeAdminResetPwdModal);

  dom.genResetPwdBtn.addEventListener('click', () => {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    let pwd = '';
    for (let i = 0; i < 8; i++) pwd += chars[Math.floor(Math.random() * chars.length)];
    dom.adminResetPwdInput.value = pwd;
  });

  dom.adminResetPwdForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const newPwd = dom.adminResetPwdInput.value.trim();
    dom.adminResetPwdMessage.classList.remove('hidden');
    if (newPwd.length < 6) {
      dom.adminResetPwdMessage.textContent = '❌ 新密碼至少需要 6 碼。';
      return;
    }
    dom.submitAdminResetPwdBtn.disabled = true;
    dom.adminResetPwdMessage.textContent = '正在重設密碼...';
    try {
      await Storage.adminResetPassword(state.resetPwdTargetUserId, newPwd);
      dom.adminResetPwdMessage.textContent = `✅ 密碼已成功重設為「${newPwd}」，請妥善通知該使用者！`;
    } catch (err) {
      dom.adminResetPwdMessage.textContent = '❌ ' + (err.message || '重設失敗');
    } finally {
      dom.submitAdminResetPwdBtn.disabled = false;
    }
  });

  // ======================== 管理員後台：單筆與批量建立帳號 ========================
  function switchAdminCreateTab(tabName) {
    dom.adminCreateTabs.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.createTab === tabName);
    });
    dom.adminSingleUserForm.classList.toggle('hidden', tabName !== 'single');
    dom.adminBulkUserForm.classList.toggle('hidden', tabName !== 'bulk');
    dom.adminCreateResultBox.classList.add('hidden');
  }

  const newTeacherSelectedSet = new Set();

  function syncNewUserRoleClassUI() {
    const isTeacher = dom.newUserRoleSelect.value === 'teacher';
    dom.newUserSingleClassRow.classList.toggle('hidden', isTeacher);
    dom.newUserTeacherClassesWrap.classList.toggle('hidden', !isTeacher);
    if (isTeacher) {
      renderTeacherClassCheckboxes(dom.newUserTeacherClassesGrid, newTeacherSelectedSet, () => {
        dom.newUserSelectedClassesCount.textContent = `已選 ${newTeacherSelectedSet.size} 班`;
      });
      dom.newUserSelectedClassesCount.textContent = `已選 ${newTeacherSelectedSet.size} 班`;
    }
  }

  dom.newUserRoleSelect.addEventListener('change', syncNewUserRoleClassUI);

  function openAdminCreateModal(tabName) {
    dom.newUserNameInput.value = '';
    dom.newUserEmailInput.value = '';
    dom.newUserClassInput.value = '';
    dom.newUserNoInput.value = '';
    newTeacherSelectedSet.clear();
    syncNewUserRoleClassUI();
    dom.bulkUsersTextarea.value = '';
    dom.bulkCsvFileInput.value = '';
    dom.bulkPreviewCount.textContent = '已偵測 0 筆資料';
    dom.adminCreateResultBox.classList.add('hidden');
    switchAdminCreateTab(tabName || 'single');
    dom.adminCreateUserModal.classList.remove('hidden');
  }

  function closeAdminCreateModal() {
    dom.adminCreateUserModal.classList.add('hidden');
  }

  function normalizeRoleInput(raw, fallback) {
    const t = String(raw || '').trim().toLowerCase();
    if (!t) return fallback || 'student';
    if (t === 'admin' || t.includes('管理')) return 'admin';
    if (t === 'teacher' || t.includes('老') || t.includes('師') || t.includes('师')) return 'teacher';
    if (t === 'student' || t.includes('學') || t.includes('学')) return 'student';
    return fallback || 'student';
  }

  function splitCsvOrTabLine(line) {
    if (line.includes('\t')) {
      return line.split('\t').map((s) => s.trim().replace(/^"|"$/g, ''));
    }
    const cols = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if ((ch === ',' || ch === '，') && !inQuotes) {
        cols.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cols.push(cur.trim());
    return cols;
  }

  function parseBulkUsersText() {
    const raw = dom.bulkUsersTextarea.value || '';
    const defaultRole = dom.bulkDefaultRoleSelect.value || 'student';
    const defaultClass = (dom.bulkDefaultClassInput.value || '').trim();
    const defaultPwd = (dom.bulkDefaultPwdInput.value || '').trim();

    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const parsed = [];

    lines.forEach((line, idx) => {
      const cols = splitCsvOrTabLine(line);
      // 自動跳過標題列
      if (idx === 0 && (cols[0].includes('帳號') || cols[0].includes('账号') || cols[0].includes('信箱') || cols[0].toLowerCase() === 'email' || cols[0].toLowerCase() === 'account' || (cols[1] && cols[1].includes('姓名')))) {
        return;
      }
      const email = (cols[0] || '').trim();
      if (!email) return;
      parsed.push({
        email,
        displayName: (cols[1] || '').trim() || email.split('@')[0],
        role: normalizeRoleInput(cols[2], defaultRole),
        className: (cols[3] || '').trim() || defaultClass,
        studentNo: (cols[4] || '').trim(),
        password: (cols[5] || '').trim() || defaultPwd,
      });
    });

    return parsed;
  }

  function renderCreateUsersResult(res) {
    dom.adminCreateResultBox.classList.remove('hidden');
    const lines = [`<div class="ok-line">✅ 成功建立 ${res.createdCount} 筆帳號${res.failedCount > 0 ? `，略過／失敗 ${res.failedCount} 筆` : '！'}</div>`];
    if (res.failed && res.failed.length > 0) {
      res.failed.forEach((f) => {
        lines.push(`<div class="err-line">• ${escapeHtml(f.email)}（${escapeHtml(f.displayName || '-')}）：${escapeHtml(f.error)}</div>`);
      });
    }
    dom.adminCreateResultBox.innerHTML = lines.join('');
  }

  dom.openSingleCreateUserBtn.addEventListener('click', () => openAdminCreateModal('single'));
  dom.openBulkCreateUserBtn.addEventListener('click', () => openAdminCreateModal('bulk'));
  dom.closeAdminCreateUserModal.addEventListener('click', closeAdminCreateModal);
  dom.cancelSingleUserBtn.addEventListener('click', closeAdminCreateModal);
  dom.cancelBulkUserBtn.addEventListener('click', closeAdminCreateModal);

  dom.adminCreateTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (btn) switchAdminCreateTab(btn.dataset.createTab);
  });

  dom.genRandomPwdBtn.addEventListener('click', () => {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    let pwd = '';
    for (let i = 0; i < 8; i++) {
      pwd += chars[Math.floor(Math.random() * chars.length)];
    }
    dom.newUserPasswordInput.value = pwd;
  });

  dom.downloadUserCsvTplBtn.addEventListener('click', () => {
    Storage.downloadUserImportTemplateCsv();
  });

  dom.bulkCsvFileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      dom.bulkUsersTextarea.value = String(reader.result || '').replace(/^\uFEFF/, '').trim();
      const rows = parseBulkUsersText();
      dom.bulkPreviewCount.textContent = `已偵測 ${rows.length} 筆資料`;
    };
    reader.readAsText(file, 'utf-8');
  });

  dom.bulkUsersTextarea.addEventListener('input', () => {
    const rows = parseBulkUsersText();
    dom.bulkPreviewCount.textContent = `已偵測 ${rows.length} 筆資料`;
  });

  dom.adminSingleUserForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    dom.submitSingleUserBtn.disabled = true;
    dom.submitSingleUserBtn.textContent = '建立中...';
    dom.adminCreateResultBox.classList.add('hidden');
    try {
      const isTeacher = dom.newUserRoleSelect.value === 'teacher';
      const classPayload = isTeacher
        ? Array.from(newTeacherSelectedSet).join(', ')
        : dom.newUserClassInput.value.trim();

      const res = await Storage.adminCreateUsers([
        {
          email: dom.newUserEmailInput.value.trim(),
          displayName: dom.newUserNameInput.value.trim(),
          role: dom.newUserRoleSelect.value,
          className: classPayload,
          studentNo: isTeacher ? '' : dom.newUserNoInput.value.trim(),
          password: dom.newUserPasswordInput.value.trim(),
        },
      ]);
      renderCreateUsersResult(res);
      if (res.createdCount > 0) {
        dom.newUserNameInput.value = '';
        dom.newUserEmailInput.value = '';
        dom.newUserNoInput.value = '';
        newTeacherSelectedSet.clear();
        syncNewUserRoleClassUI();
        await renderAdminView();
      }
    } catch (err) {
      dom.adminCreateResultBox.classList.remove('hidden');
      dom.adminCreateResultBox.innerHTML = `<div class="err-line">❌ ${escapeHtml(err.message || '建立失敗')}</div>`;
    } finally {
      dom.submitSingleUserBtn.disabled = false;
      dom.submitSingleUserBtn.textContent = '建立此帳號';
    }
  });

  dom.adminBulkUserForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const list = parseBulkUsersText();
    if (list.length === 0) {
      dom.adminCreateResultBox.classList.remove('hidden');
      dom.adminCreateResultBox.innerHTML = '<div class="err-line">❌ 請先貼上或匯入至少一筆有效的帳號名單。</div>';
      return;
    }

    dom.submitBulkUserBtn.disabled = true;
    dom.submitBulkUserBtn.textContent = `正在建立 ${list.length} 筆帳號...`;
    dom.adminCreateResultBox.classList.add('hidden');

    try {
      const res = await Storage.adminCreateUsers(list);
      renderCreateUsersResult(res);
      if (res.createdCount > 0) {
        await renderAdminView();
      }
    } catch (err) {
      dom.adminCreateResultBox.classList.remove('hidden');
      dom.adminCreateResultBox.innerHTML = `<div class="err-line">❌ ${escapeHtml(err.message || '批量建立失敗')}</div>`;
    } finally {
      dom.submitBulkUserBtn.disabled = false;
      dom.submitBulkUserBtn.textContent = '開始批量建立';
    }
  });

  // ======================== 勾選老師班級彈窗事件 ========================
  function closePickClassesModal() {
    dom.pickClassesModal.classList.add('hidden');
  }
  dom.closePickClassesModal.addEventListener('click', closePickClassesModal);
  dom.cancelPickClassesBtn.addEventListener('click', closePickClassesModal);

  dom.pickClassesSelectAllBtn.addEventListener('click', () => {
    getAllSchoolClassesCatalog().forEach((c) => state.pickClassesSelected.add(c));
    renderPickClassesModalGroups();
  });

  dom.pickClassesClearBtn.addEventListener('click', () => {
    state.pickClassesSelected.clear();
    renderPickClassesModalGroups();
  });

  dom.pickCustomClassAddBtn.addEventListener('click', () => {
    const val = (dom.pickCustomClassInput.value || '').trim().toUpperCase();
    if (!val) return;
    state.pickClassesSelected.add(val);
    dom.pickCustomClassInput.value = '';
    renderPickClassesModalGroups();
  });

  dom.savePickClassesBtn.addEventListener('click', async () => {
    const uid = state.pickClassesTargetUserId;
    const existing = state.adminUsersCache.find((u) => String(u.id) === String(uid));
    if (!existing) return;

    dom.savePickClassesBtn.disabled = true;
    dom.savePickClassesBtn.textContent = '儲存中...';
    try {
      await Storage.adminUpdateUser(uid, {
        role: 'teacher',
        className: Array.from(state.pickClassesSelected).join(', '),
        studentNo: existing.student_no || '',
        isActive: existing.is_active !== false,
      });
      closePickClassesModal();
      await renderAdminView();
    } catch (err) {
      alert('儲存班級失敗：' + (err.message || '請稍後再試'));
    } finally {
      dom.savePickClassesBtn.disabled = false;
      dom.savePickClassesBtn.textContent = '確認並儲存班級';
    }
  });

  // ======================== 管理員後台事件 ========================
  dom.adminRefreshBtn.addEventListener('click', renderAdminView);
  dom.adminSearchInput.addEventListener('input', filterAndPaintAdminTable);
  dom.adminRoleFilter.addEventListener('change', filterAndPaintAdminTable);
  dom.adminClassFilter.addEventListener('change', filterAndPaintAdminTable);
  dom.adminSortSelect.addEventListener('change', filterAndPaintAdminTable);

  dom.adminExportUsersBtn.addEventListener('click', () => {
    const tag = dom.adminClassFilter.value === 'all' ? '全校' : dom.adminClassFilter.value;
    Storage.exportUsersCsv(state.adminFilteredUsers, tag);
  });

  dom.adminSelectAllCheckbox.addEventListener('change', () => {
    const me = Storage.getUser();
    const checkAll = dom.adminSelectAllCheckbox.checked;
    state.adminFilteredUsers.forEach((u) => {
      if (me && String(u.id) === String(me.id)) return;
      if (checkAll) state.adminSelectedUserIds.add(String(u.id));
      else state.adminSelectedUserIds.delete(String(u.id));
    });
    filterAndPaintAdminTable();
  });

  dom.adminClearSelectBtn.addEventListener('click', () => {
    state.adminSelectedUserIds.clear();
    filterAndPaintAdminTable();
  });

  dom.adminUsersTableBody.addEventListener('change', (e) => {
    const cb = e.target.closest('input[data-admin-select]');
    if (!cb) return;
    const uid = cb.dataset.adminSelect;
    if (cb.checked) state.adminSelectedUserIds.add(String(uid));
    else state.adminSelectedUserIds.delete(String(uid));
    const tr = cb.closest('tr');
    if (tr) tr.classList.toggle('highlight-row', cb.checked);
    updateAdminBulkBarUI();
  });

  // 批量操作按鈕：批量改班級（升班）、批量重設密碼、批量啟用／停用、批量刪除
  dom.adminBulkClassBtn.addEventListener('click', async () => {
    const ids = Array.from(state.adminSelectedUserIds);
    if (ids.length === 0) return;
    const targetCls = prompt(`將已勾選的 ${ids.length} 個帳號統一更改班級為（例如：P6A）：`, '');
    if (!targetCls || !targetCls.trim()) return;
    try {
      await Storage.adminBulkUpdateUsers(ids, { className: targetCls.trim().toUpperCase() });
      state.adminSelectedUserIds.clear();
      await renderAdminView();
      alert(`已成功將 ${ids.length} 個帳號的班級更新為「${targetCls.trim().toUpperCase()}」！`);
    } catch (err) {
      alert('批量改班級失敗：' + (err.message || '請稍後再試'));
    }
  });

  dom.adminBulkPwdBtn.addEventListener('click', async () => {
    const ids = Array.from(state.adminSelectedUserIds);
    if (ids.length === 0) return;
    const newPwd = prompt(`請輸入要為這 ${ids.length} 個帳號統一重設的新密碼（至少 6 碼）：`, '123456');
    if (!newPwd) return;
    if (newPwd.trim().length < 6) {
      alert('密碼至少需要 6 碼！');
      return;
    }
    dom.adminBulkPwdBtn.disabled = true;
    try {
      const res = await Storage.adminBulkResetPassword(ids, newPwd.trim());
      state.adminSelectedUserIds.clear();
      await renderAdminView();
      alert(`批量重設密碼完成！成功 ${res.updatedCount} 筆${res.failedCount ? `，失敗 ${res.failedCount} 筆` : ''}。`);
    } catch (err) {
      alert('批量重設密碼失敗：' + (err.message || '請確認已部署最新版雲端函式'));
    } finally {
      dom.adminBulkPwdBtn.disabled = false;
    }
  });

  dom.adminBulkEnableBtn.addEventListener('click', async () => {
    const ids = Array.from(state.adminSelectedUserIds);
    if (ids.length === 0) return;
    try {
      await Storage.adminBulkUpdateUsers(ids, { isActive: true });
      state.adminSelectedUserIds.clear();
      await renderAdminView();
    } catch (err) {
      alert('批量啟用失敗：' + (err.message || '請稍後再試'));
    }
  });

  dom.adminBulkDisableBtn.addEventListener('click', async () => {
    const ids = Array.from(state.adminSelectedUserIds);
    if (ids.length === 0) return;
    if (!confirm(`確定要批量停用這 ${ids.length} 個帳號嗎？停用後將暫時無法登入。`)) return;
    try {
      await Storage.adminBulkUpdateUsers(ids, { isActive: false });
      state.adminSelectedUserIds.clear();
      await renderAdminView();
    } catch (err) {
      alert('批量停用失敗：' + (err.message || '請稍後再試'));
    }
  });

  dom.adminBulkDeleteBtn.addEventListener('click', async () => {
    const ids = Array.from(state.adminSelectedUserIds);
    if (ids.length === 0) return;
    if (!confirm(`⚠️ 危險操作：確定要「永久刪除」已勾選的 ${ids.length} 個帳號與其練習紀錄嗎？\n此動作無法復原！`)) return;

    const orig = dom.adminBulkDeleteBtn.textContent;
    dom.adminBulkDeleteBtn.disabled = true;
    dom.adminBulkDeleteBtn.textContent = `刪除中 (${ids.length})...`;
    try {
      const res = await Storage.adminDeleteUsers(ids);
      state.adminSelectedUserIds.clear();
      await renderAdminView();
      alert(`已永久刪除 ${res.deletedCount} 個帳號${res.failedCount ? `（失敗 ${res.failedCount} 筆）` : ''}。`);
    } catch (err) {
      alert('批量刪除失敗：' + (err.message || '請確認已部署最新版雲端函式'));
    } finally {
      dom.adminBulkDeleteBtn.disabled = false;
      dom.adminBulkDeleteBtn.textContent = orig;
    }
  });

  dom.adminUsersTableBody.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-admin-act]');
    if (!btn) return;
    const tr = btn.closest('tr[data-user-id]');
    if (!tr) return;

    const uid = tr.dataset.userId;
    const act = btn.dataset.adminAct;

    if (act === 'pick-classes') {
      openPickClassesModal(uid);
      return;
    }

    if (act === 'reset-pwd') {
      openAdminResetPwdModal(uid);
      return;
    }

    if (act === 'delete') {
      const target = state.adminUsersCache.find((u) => String(u.id) === String(uid));
      const label = target ? `${target.display_name}（${target.email}）` : uid;
      if (!confirm(`⚠️ 確定要永久刪除帳號「${label}」嗎？此動作無法復原。`)) return;
      btn.disabled = true;
      btn.textContent = '刪除中...';
      try {
        await Storage.adminDeleteUsers([uid]);
        state.adminSelectedUserIds.delete(String(uid));
        await renderAdminView();
      } catch (err) {
        alert('刪除失敗：' + (err.message || '請確認已部署最新版雲端函式'));
        btn.disabled = false;
        btn.textContent = '🗑️ 刪除';
      }
      return;
    }

    const roleSel = tr.querySelector('[data-field="role"]');
    const classInput = tr.querySelector('[data-field="className"]');
    const noInput = tr.querySelector('[data-field="studentNo"]');

    const existing = state.adminUsersCache.find((u) => String(u.id) === String(uid));
    let nextActive = existing ? existing.is_active !== false : true;
    if (act === 'toggle') {
      nextActive = btn.dataset.active !== '1';
      if (!nextActive && !confirm(`確定要停用「${existing ? existing.display_name : uid}」的帳號嗎？停用後該帳號將無法登入。`)) {
        return;
      }
    }

    const origText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '處理中...';
    try {
      await Storage.adminUpdateUser(uid, {
        role: roleSel ? roleSel.value : (existing ? existing.role : 'student'),
        className: classInput ? classInput.value : '',
        studentNo: noInput ? noInput.value : '',
        isActive: nextActive,
      });
      await renderAdminView();
    } catch (err) {
      alert('更新失敗：' + (err.message || '請確認權限'));
      btn.disabled = false;
      btn.textContent = origText;
    }
  });

  // 課堂代碼事件（學生領題）
  dom.exitAssignmentBtn.addEventListener('click', () => {
    if (confirm('確定要離開目前的課堂測評模式回到自由練習嗎？')) {
      exitAssignmentMode();
    }
  });

  dom.joinClassroomForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = dom.joinCodeInput.value.trim();
    const cls = dom.joinClassInput.value.trim().toUpperCase();
    const no = dom.joinStudentNoInput.value.trim();
    const name = dom.joinStudentNameInput.value.trim();

    if (!cls || !no) {
      dom.joinClassroomMessage.classList.remove('hidden');
      dom.joinClassroomMessage.textContent = '請填寫班級與座號／學號。';
      return;
    }

    dom.joinClassroomMessage.classList.remove('hidden');
    dom.joinClassroomMessage.textContent = '正在查詢課堂任務...';
    dom.joinClassroomBtn.disabled = true;

    const res = await Storage.lookupAssignmentByCode(code, name, cls, no);
    dom.joinClassroomBtn.disabled = false;

    if (!res || !res.ok) {
      dom.joinClassroomMessage.textContent = '❌ ' + ((res && res.error) || '無法領取任務');
      return;
    }

    if (res.attempts_used >= res.assignment.max_attempts) {
      dom.joinClassroomMessage.textContent = `你已完成本次測評（${res.attempts_used} / ${res.assignment.max_attempts} 次），已達作答上限。`;
      return;
    }

    const finalDisplayName = res.resolved_name || name || `${cls} ${no}號`;
    dom.joinClassroomMessage.classList.add('hidden');
    enterAssignmentMode(res.assignment, finalDisplayName, no, cls, res.attempts_used);
  });

  // 教師後台事件
  dom.teacherRefreshBtn.addEventListener('click', renderTeacherView);

  dom.teacherClassFilter.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.teacherSelectedClass = btn.dataset.cls;
    renderTeacherClassFilter(getTeacherAvailableClasses());
    paintTeacherFilteredContent();
  });

  dom.teacherSubTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.teacherSubTab = btn.dataset.teacherTab;
    dom.teacherSubTabs.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    paintTeacherFilteredContent();
  });

  function populateAssignmentClassSelector() {
    const user = Storage.getUser();
    const classes = getTeacherAvailableClasses();
    dom.asgnClassSelect.innerHTML = '';

    classes.forEach((cls) => {
      const opt = document.createElement('option');
      opt.value = cls;
      opt.textContent = cls;
      dom.asgnClassSelect.appendChild(opt);
    });

    if (user && user.role === 'admin') {
      const customOpt = document.createElement('option');
      customOpt.value = '__custom__';
      customOpt.textContent = '＋ 手動輸入其他班級...';
      dom.asgnClassSelect.appendChild(customOpt);
    }

    if (state.teacherSelectedClass !== 'all' && classes.includes(state.teacherSelectedClass)) {
      dom.asgnClassSelect.value = state.teacherSelectedClass;
    }

    const useCustom = dom.asgnClassSelect.value === '__custom__' || classes.length === 0;
    dom.asgnClassInput.classList.toggle('hidden', !useCustom);
    dom.asgnClassInput.required = useCustom;
    if (!useCustom) dom.asgnClassInput.value = '';
  }

  dom.asgnClassSelect.addEventListener('change', () => {
    const useCustom = dom.asgnClassSelect.value === '__custom__';
    dom.asgnClassInput.classList.toggle('hidden', !useCustom);
    dom.asgnClassInput.required = useCustom;
    if (useCustom) dom.asgnClassInput.focus();
  });

  dom.openCreateAssignmentBtn.addEventListener('click', () => {
    dom.asgnTitleInput.value = '';
    dom.asgnContentInput.value = '';
    dom.asgnCustomDurationInput.value = '';
    dom.createAsgnMessage.classList.add('hidden');
    const isTime = dom.asgnModeSelect.value === 'time';
    dom.asgnDurationField.classList.toggle('hidden', !isTime);
    dom.asgnCustomDurationInput.classList.toggle('hidden', !isTime || dom.asgnDurationSelect.value !== 'custom');
    dom.asgnPinyinField.classList.toggle('hidden', dom.asgnLangSelect.value === 'en');
    dom.asgnPinyinSelect.value = 'true';
    populateAssignmentClassSelector();
    populateTemplatePicker();
    dom.createAssignmentModal.classList.remove('hidden');
    dom.asgnTitleInput.focus();
  });

  function closeCreateAsgnModal() {
    dom.createAssignmentModal.classList.add('hidden');
  }
  dom.closeCreateAsgnModal.addEventListener('click', closeCreateAsgnModal);
  dom.cancelCreateAsgnBtn.addEventListener('click', closeCreateAsgnModal);

  dom.asgnLangSelect.addEventListener('change', () => {
    dom.asgnPinyinField.classList.toggle('hidden', dom.asgnLangSelect.value === 'en');
    populateTemplatePicker();
  });
  dom.asgnModeSelect.addEventListener('change', () => {
    const isTime = dom.asgnModeSelect.value === 'time';
    dom.asgnDurationField.classList.toggle('hidden', !isTime);
    dom.asgnCustomDurationInput.classList.toggle('hidden', !isTime || dom.asgnDurationSelect.value !== 'custom');
    dom.asgnCustomDurationInput.required = isTime && dom.asgnDurationSelect.value === 'custom';
  });

  dom.asgnDurationSelect.addEventListener('change', () => {
    const isCustom = dom.asgnModeSelect.value === 'time' && dom.asgnDurationSelect.value === 'custom';
    dom.asgnCustomDurationInput.classList.toggle('hidden', !isCustom);
    dom.asgnCustomDurationInput.required = isCustom;
    if (isCustom) dom.asgnCustomDurationInput.focus();
  });

  dom.asgnTemplatePicker.addEventListener('change', () => {
    if (!dom.asgnTemplatePicker.value) return;
    try {
      const tpl = JSON.parse(dom.asgnTemplatePicker.value);
      const pickedCls = dom.asgnClassSelect.value === '__custom__'
        ? dom.asgnClassInput.value.trim()
        : dom.asgnClassSelect.value;
      if (!dom.asgnTitleInput.value.trim()) {
        dom.asgnTitleInput.value = `${pickedCls || ''} ${tpl.title} 測評`.trim();
      }
      dom.asgnContentInput.value = tpl.content;
    } catch {
      // 忽略
    }
  });

  dom.createAssignmentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const content = dom.asgnContentInput.value.trim();
    if (content.length < 5) {
      dom.createAsgnMessage.classList.remove('hidden');
      dom.createAsgnMessage.textContent = '題目內容至少需要 5 個字。';
      return;
    }

    dom.submitCreateAsgnBtn.disabled = true;
    dom.createAsgnMessage.classList.remove('hidden');
    dom.createAsgnMessage.textContent = '正在發佈任務...';

    try {
      const selectedClassName = dom.asgnClassSelect.value === '__custom__'
        ? dom.asgnClassInput.value.trim()
        : dom.asgnClassSelect.value;

      let chosenDuration = 0;
      if (dom.asgnModeSelect.value === 'time') {
        const mins = dom.asgnDurationSelect.value === 'custom'
          ? Math.max(1, Math.min(60, Math.round(Number(dom.asgnCustomDurationInput.value) || 1)))
          : Number(dom.asgnDurationSelect.value);
        chosenDuration = mins * 60;
      }

      const created = await Storage.createAssignment({
        title: dom.asgnTitleInput.value,
        className: selectedClassName,
        language: dom.asgnLangSelect.value,
        mode: dom.asgnModeSelect.value,
        durationSeconds: chosenDuration,
        maxAttempts: Number(dom.asgnMaxAttemptsSelect.value),
        gradePreset: dom.asgnGradePresetSelect.value,
        allowPinyin: dom.asgnPinyinSelect.value !== 'false',
        validDays: Number(dom.asgnValidDaysSelect.value),
        content,
      });
      closeCreateAsgnModal();
      await renderTeacherView();
      openAssignmentDetail(created.id);
    } catch (err) {
      dom.createAsgnMessage.textContent = '發佈失敗：' + (err.message || '請稍後再試');
    } finally {
      dom.submitCreateAsgnBtn.disabled = false;
    }
  });

  dom.teacherAssignmentList.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    const id = btn.dataset.id;

    if (act === 'detail') {
      openAssignmentDetail(id);
    } else if (act === 'link') {
      copyTextFeedback(btn, buildStudentShareLink(btn.dataset.code), '✓ 已複製連結');
    } else if (act === 'csv') {
      const asgn = state.teacherAssignmentsCache.find((a) => String(a.id) === String(id));
      if (asgn) Storage.exportSubmissionsCsv(asgn);
    } else if (act === 'toggle') {
      const asgn = state.teacherAssignmentsCache.find((a) => String(a.id) === String(id));
      if (asgn) {
        await Storage.toggleAssignmentActive(id, !asgn.is_active);
        renderTeacherView();
      }
    } else if (act === 'delete') {
      if (confirm('確定要刪除此測評任務與其所有學生提交紀錄嗎？')) {
        await Storage.deleteAssignment(id);
        renderTeacherView();
      }
    }
  });

  // 任務明細與請假管理彈窗事件
  dom.closeDetailAsgnModal.addEventListener('click', () => {
    dom.assignmentDetailModal.classList.add('hidden');
  });

  dom.copyCodeBtn.addEventListener('click', () => {
    copyTextFeedback(dom.copyCodeBtn, dom.detailBigCode.textContent.trim(), '✓ 已複製代碼');
  });

  dom.copyShareLinkBtn.addEventListener('click', () => {
    copyTextFeedback(dom.copyShareLinkBtn, buildStudentShareLink(dom.detailBigCode.textContent.trim()), '✓ 已複製直達連結');
  });

  dom.exportCsvBtn.addEventListener('click', () => {
    const asgn = state.teacherAssignmentsCache.find((a) => String(a.id) === String(state.detailAssignmentId));
    if (asgn) Storage.exportSubmissionsCsv(asgn);
  });

  dom.detailSubmissionsBody.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-del-sub]');
    if (!btn) return;
    if (!confirm('確定刪除此筆成績，讓學生可以重新作答？')) return;
    await Storage.deleteSubmission(btn.dataset.delSub);
    await renderTeacherView();
    openAssignmentDetail(state.detailAssignmentId);
  });

  dom.addLeaveForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await Storage.addLeaveStudent(
        state.detailAssignmentId,
        dom.leaveStudentNameInput.value,
        dom.leaveReasonInput.value
      );
      dom.leaveStudentNameInput.value = '';
      dom.leaveReasonInput.value = '';
      await renderTeacherView();
      openAssignmentDetail(state.detailAssignmentId);
    } catch (err) {
      alert(err.message || '新增請假名單失敗');
    }
  });

  dom.detailUnsubmittedList.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-quick-leave]');
    if (!btn) return;
    try {
      await Storage.addLeaveStudent(state.detailAssignmentId, btn.dataset.quickLeave, '請假補測');
      await renderTeacherView();
      openAssignmentDetail(state.detailAssignmentId);
    } catch (err) {
      alert(err.message || '登記請假失敗');
    }
  });

  dom.detailLeavesList.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-del-leave]');
    if (!btn) return;
    await Storage.removeLeaveStudent(btn.dataset.delLeave);
    await renderTeacherView();
    openAssignmentDetail(state.detailAssignmentId);
  });

  // 歷史與三維排行榜控制
  dom.historyLangFilter.addEventListener('change', renderHistoryView);
  dom.clearHistoryBtn.addEventListener('click', () => {
    if (confirm('確定要清除個人練習紀錄嗎？此動作無法復原。')) {
      Storage.clearLocalHistory();
      renderHistoryView();
    }
  });

  dom.leaderboardBoardTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.leaderboardBoard = btn.dataset.board;
    dom.leaderboardBoardTabs.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    renderLeaderboardView();
  });

  dom.leaderboardLangTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.leaderboardLang = btn.dataset.lang;
    dom.leaderboardLangTabs.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    renderLeaderboardView();
  });

  // ======================== 互動腦圖：學生端編輯、作業交卷與教師批改 ========================
  let mmEditor = null;
  let mmPreviewInstance = null;

  const MM_SKELETON_PRESETS = {
    blank: { root: '我的主題', branches: '' },
    reading: { root: '讀書心得', branches: '書名與作者, 主要角色, 精彩情節, 我的感想' },
    essay: { root: '作文構思', branches: '起因, 經過, 高潮, 結尾與收穫' },
    science: { root: '自然觀察筆記', branches: '外型特徵, 生活環境, 習性特點, 有趣發現' },
  };

  function buildMindmapShareLink(code) {
    const base = window.location.href.split('?')[0].split('#')[0];
    return `${base}?mmcode=${encodeURIComponent(code)}`;
  }

  function renderMindmapColorSwatches(activeHex) {
    if (!Mindmap || !dom.mmColorSwatches) return;
    dom.mmColorSwatches.innerHTML = Mindmap.PALETTE
      .map((p) => {
        const isActive = activeHex && activeHex.toLowerCase() === p.hex.toLowerCase();
        return `<button type="button" class="mm-color-dot${isActive ? ' active' : ''}" data-mm-color="${p.hex}" style="background:${p.hex}" title="${p.name}" aria-label="${p.name}"></button>`;
      })
      .join('');
  }

  function ensureStudentMindmapEditor() {
    if (mmEditor || !Mindmap || !dom.mmCanvasContainer) return;
    mmEditor = Mindmap.createInstance(dom.mmCanvasContainer, {
      readOnly: false,
      layout: 'balanced',
      onChange: (info) => {
        dom.mmNodeCounter.textContent = `節點數：${info.nodeCount}`;
        dom.mmUndoBtn.disabled = !info.canUndo;
        dom.mmRedoBtn.disabled = !info.canRedo;
        if (!state.activeMindmapTask) {
          Storage.saveMindmapDraft(info.tree);
        }
      },
      onSelect: (node, isRoot) => {
        dom.mmDeleteNodeBtn.disabled = Boolean(isRoot);
        dom.mmMoveUpBtn.disabled = Boolean(isRoot);
        dom.mmMoveDownBtn.disabled = Boolean(isRoot);
        renderMindmapColorSwatches(node && node.color);
      },
      onZoomChange: (pct) => {
        dom.mmZoomLabel.textContent = `${pct}%`;
      },
    });

    const draft = Storage.loadMindmapDraft();
    mmEditor.setData(draft || Mindmap.createDefaultTree(), true);
    renderMindmapColorSwatches(Mindmap.PALETTE[0].hex);
  }

  function updateMindmapTaskBanner() {
    const active = state.activeMindmapTask;
    dom.mmTaskBanner.classList.toggle('hidden', !active);
    dom.mmFreeBar.classList.toggle('hidden', Boolean(active));

    if (!active) {
      dom.mmTaskFeedbackChip.classList.add('hidden');
      return;
    }

    const { task, studentName, studentNo, className, submission } = active;
    dom.mmBannerCode.textContent = `代碼 ${task.code}`;
    dom.mmBannerTitle.textContent = `${task.title} · ${task.class_name}`;
    const noText = studentNo ? `（${className || task.class_name} ${studentNo}號）` : '';
    dom.mmBannerMeta.textContent = `學生：${studentName}${noText}`;
    dom.mmBannerDesc.textContent = task.description ? `要求：${task.description}` : '';

    if (submission && (submission.teacher_grade || submission.teacher_comment)) {
      const gradeTxt = submission.teacher_grade ? `等第 ${submission.teacher_grade}` : '';
      const commentTxt = submission.teacher_comment ? ` · 評語：${submission.teacher_comment}` : '';
      dom.mmTaskFeedbackChip.textContent = `🏆 老師批改：${gradeTxt}${commentTxt}`;
      dom.mmTaskFeedbackChip.classList.remove('hidden');
    } else if (submission) {
      dom.mmTaskFeedbackChip.textContent = '✓ 已繳交（可修改後再次提交更新）';
      dom.mmTaskFeedbackChip.classList.remove('hidden');
    } else {
      dom.mmTaskFeedbackChip.classList.add('hidden');
    }
  }

  function enterMindmapTaskMode(res, fallbackClass, fallbackNo, fallbackName) {
    ensureStudentMindmapEditor();
    const task = res.task;
    const sub = res.existing_submission || null;
    const resolvedClass = (res.resolved_class || fallbackClass || task.class_name || '').toUpperCase();
    const resolvedNo = res.resolved_no || fallbackNo || '';
    const resolvedName = res.resolved_name || fallbackName || `${resolvedClass} ${resolvedNo}號`.trim();

    state.activeMindmapTask = {
      task,
      studentName: resolvedName,
      studentNo: resolvedNo,
      className: resolvedClass,
      submission: sub,
    };

    const initialData = (sub && sub.map_data) ? sub.map_data : task.template_data;
    mmEditor.setData(initialData || Mindmap.createDefaultTree(), true);
    updateMindmapTaskBanner();
    window.setTimeout(() => { if (mmEditor) mmEditor.fitToView(); }, 50);
  }

  async function renderStudentClassMindmapTasks() {
    const user = Storage.getUser();
    if (!user || user.role !== 'student' || state.activeMindmapTask) {
      dom.mmMyTasksBar.classList.add('hidden');
      return;
    }
    const list = await Storage.listStudentClassMindmapTasks();
    if (!list || list.length === 0) {
      dom.mmMyTasksBar.classList.add('hidden');
      return;
    }
    dom.mmMyTasksBar.classList.remove('hidden');
    dom.mmMyTaskPills.innerHTML = list
      .map((t) => {
        const sub = t.mySubmission;
        const badge = sub
          ? (sub.teacher_grade ? `<span class="grade-chip gold">${escapeHtml(sub.teacher_grade)}</span>` : '<span class="grade-chip green">已交</span>')
          : '<span class="grade-chip muted">待做</span>';
        return `<button type="button" class="mm-task-pill" data-open-mm-code="${escapeHtml(t.code)}">🧠 ${escapeHtml(t.title)} ${badge}</button>`;
      })
      .join('');
  }

  function openJoinMindmapModal(prefillCode) {
    const user = Storage.getUser();
    dom.mmJoinCodeInput.value = prefillCode || '';
    if (user && user.role !== 'guest') {
      if (user.className) dom.mmJoinClassInput.value = user.className;
      if (user.studentNo) dom.mmJoinNoInput.value = user.studentNo;
      if (user.displayName) dom.mmJoinNameInput.value = user.displayName;
    }
    dom.mmJoinMessage.classList.add('hidden');
    dom.joinMindmapModal.classList.remove('hidden');
    window.setTimeout(() => {
      if (prefillCode) dom.mmJoinClassInput.focus();
      else dom.mmJoinCodeInput.focus();
    }, 40);
  }

  function closeJoinMindmapModal() {
    dom.joinMindmapModal.classList.add('hidden');
  }

  dom.mmOpenJoinBtn.addEventListener('click', () => openJoinMindmapModal(''));
  dom.closeJoinMindmapModal.addEventListener('click', closeJoinMindmapModal);
  dom.cancelJoinMindmapBtn.addEventListener('click', closeJoinMindmapModal);

  dom.mmMyTaskPills.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-open-mm-code]');
    if (!btn) return;
    const user = Storage.getUser();
    const code = btn.dataset.openMmCode;
    const res = await Storage.lookupMindmapTaskByCode(
      code,
      user ? user.displayName : '',
      user ? user.className : '',
      user ? user.studentNo : ''
    );
    if (!res || !res.ok) {
      alert((res && res.error) || '無法載入此腦圖任務');
      return;
    }
    enterMindmapTaskMode(res, user && user.className, user && user.studentNo, user && user.displayName);
  });

  dom.joinMindmapForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = dom.mmJoinCodeInput.value.trim();
    const cls = dom.mmJoinClassInput.value.trim().toUpperCase();
    const no = dom.mmJoinNoInput.value.trim();
    const name = dom.mmJoinNameInput.value.trim();

    dom.mmJoinMessage.classList.remove('hidden');
    dom.mmJoinMessage.textContent = '正在查詢腦圖任務...';
    dom.submitJoinMindmapBtn.disabled = true;

    const res = await Storage.lookupMindmapTaskByCode(code, name, cls, no);
    dom.submitJoinMindmapBtn.disabled = false;

    if (!res || !res.ok) {
      dom.mmJoinMessage.textContent = '❌ ' + ((res && res.error) || '無法領取腦圖任務');
      return;
    }
    closeJoinMindmapModal();
    enterMindmapTaskMode(res, cls, no, name);
  });

  dom.mmSubmitWorkBtn.addEventListener('click', async () => {
    if (!state.activeMindmapTask || !mmEditor) return;
    const { task, studentName, studentNo, className } = state.activeMindmapTask;
    const mapData = mmEditor.getData();
    const nodeCount = mmEditor.getNodeCount();

    dom.mmSubmitWorkBtn.disabled = true;
    dom.mmSubmitWorkBtn.textContent = '⏳ 提交中...';
    try {
      const res = await Storage.submitMindmapWork({
        code: task.code,
        studentName,
        studentNo,
        className,
        mapData,
        nodeCount,
      });
      if (!res || !res.ok) {
        alert('❌ 提交失敗：' + ((res && res.error) || '請稍後再試'));
        return;
      }
      state.activeMindmapTask.submission = Object.assign(
        {},
        state.activeMindmapTask.submission || {},
        { id: res.submission_id, map_data: mapData, node_count: nodeCount, updated_at: res.updated_at }
      );
      updateMindmapTaskBanner();
      alert(`✅ 腦圖作品已成功提交給老師！（共 ${nodeCount} 個節點）`);
    } finally {
      dom.mmSubmitWorkBtn.disabled = false;
      dom.mmSubmitWorkBtn.textContent = '📤 提交給老師';
    }
  });

  dom.mmExitTaskBtn.addEventListener('click', () => {
    if (!confirm('確定要離開目前的腦圖作業模式，回到自由創作畫布嗎？')) return;
    state.activeMindmapTask = null;
    updateMindmapTaskBanner();
    const draft = Storage.loadMindmapDraft();
    if (mmEditor) mmEditor.setData(draft || Mindmap.createDefaultTree(), true);
    renderStudentClassMindmapTasks();
  });

  dom.mmResetCanvasBtn.addEventListener('click', () => {
    if (!confirm('確定要清空目前畫布，重新建立一張新的空白腦圖嗎？')) return;
    ensureStudentMindmapEditor();
    mmEditor.setData(Mindmap.createDefaultTree(), true);
  });

  // 腦圖工具列按鈕綁定
  dom.mmAddChildBtn.addEventListener('click', () => { ensureStudentMindmapEditor(); mmEditor.addChild(); });
  dom.mmAddSiblingBtn.addEventListener('click', () => { ensureStudentMindmapEditor(); mmEditor.addSibling(); });
  dom.mmEditNodeBtn.addEventListener('click', () => { ensureStudentMindmapEditor(); mmEditor.editSelected(); });
  dom.mmMoveUpBtn.addEventListener('click', () => { ensureStudentMindmapEditor(); mmEditor.moveSelected(-1); });
  dom.mmMoveDownBtn.addEventListener('click', () => { ensureStudentMindmapEditor(); mmEditor.moveSelected(1); });
  dom.mmDeleteNodeBtn.addEventListener('click', () => { ensureStudentMindmapEditor(); mmEditor.deleteSelected(); });
  dom.mmUndoBtn.addEventListener('click', () => { ensureStudentMindmapEditor(); mmEditor.undo(); });
  dom.mmRedoBtn.addEventListener('click', () => { ensureStudentMindmapEditor(); mmEditor.redo(); });
  dom.mmZoomOutBtn.addEventListener('click', () => { ensureStudentMindmapEditor(); mmEditor.zoomBy(-0.15); });
  dom.mmZoomInBtn.addEventListener('click', () => { ensureStudentMindmapEditor(); mmEditor.zoomBy(0.15); });
  dom.mmFitBtn.addEventListener('click', () => { ensureStudentMindmapEditor(); mmEditor.fitToView(); });

  dom.mmColorSwatches.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-mm-color]');
    if (!btn || !mmEditor) return;
    mmEditor.setSelectedColor(btn.dataset.mmColor);
  });

  dom.mmLayoutSelector.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-mm-layout]');
    if (!btn || !mmEditor) return;
    dom.mmLayoutSelector.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    mmEditor.setLayout(btn.dataset.mmLayout);
  });

  dom.mmExportPngBtn.addEventListener('click', () => {
    ensureStudentMindmapEditor();
    const user = Storage.getUser();
    const active = state.activeMindmapTask;
    const title = active ? active.task.title : (mmEditor.getData().text || '我的腦圖');
    const author = active ? active.studentName : (user ? user.displayName : '');
    const footer = `TypeFlow 腦圖 · ${title}${author ? ' · ' + author : ''}`;
    mmEditor.exportPng(`TypeFlow_腦圖_${title}`, footer);
  });

  // ======================== 教師後台：建立與批改腦圖任務 ========================
  function populateMindmapClassSelector() {
    const user = Storage.getUser();
    const classes = getTeacherAvailableClasses();
    dom.mmTaskClassSelect.innerHTML = '';

    classes.forEach((cls) => {
      const opt = document.createElement('option');
      opt.value = cls;
      opt.textContent = cls;
      dom.mmTaskClassSelect.appendChild(opt);
    });

    if (user && user.role === 'admin') {
      const customOpt = document.createElement('option');
      customOpt.value = '__custom__';
      customOpt.textContent = '＋ 手動輸入其他班級...';
      dom.mmTaskClassSelect.appendChild(customOpt);
    }

    if (state.teacherSelectedClass !== 'all' && classes.includes(state.teacherSelectedClass)) {
      dom.mmTaskClassSelect.value = state.teacherSelectedClass;
    }

    const useCustom = dom.mmTaskClassSelect.value === '__custom__' || classes.length === 0;
    dom.mmTaskClassInput.classList.toggle('hidden', !useCustom);
    dom.mmTaskClassInput.required = useCustom;
    if (!useCustom) dom.mmTaskClassInput.value = '';
  }

  dom.mmTaskClassSelect.addEventListener('change', () => {
    const useCustom = dom.mmTaskClassSelect.value === '__custom__';
    dom.mmTaskClassInput.classList.toggle('hidden', !useCustom);
    dom.mmTaskClassInput.required = useCustom;
    if (useCustom) dom.mmTaskClassInput.focus();
  });

  dom.openCreateMindmapBtn.addEventListener('click', () => {
    dom.mmTaskTitleInput.value = '';
    dom.mmTaskRootInput.value = '';
    dom.mmTaskBranchesInput.value = '';
    dom.mmTaskDescInput.value = '';
    dom.createMindmapMessage.classList.add('hidden');
    populateMindmapClassSelector();
    dom.createMindmapTaskModal.classList.remove('hidden');
    dom.mmTaskTitleInput.focus();
  });

  function closeCreateMindmapModal() {
    dom.createMindmapTaskModal.classList.add('hidden');
  }
  dom.closeCreateMindmapModal.addEventListener('click', closeCreateMindmapModal);
  dom.cancelCreateMindmapBtn.addEventListener('click', closeCreateMindmapModal);

  dom.mmTaskPresetPills.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-mm-preset]');
    if (!btn) return;
    const preset = MM_SKELETON_PRESETS[btn.dataset.mmPreset];
    if (!preset) return;
    if (!dom.mmTaskRootInput.value.trim()) dom.mmTaskRootInput.value = preset.root;
    dom.mmTaskBranchesInput.value = preset.branches;
  });

  dom.createMindmapTaskForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    dom.submitCreateMindmapBtn.disabled = true;
    dom.createMindmapMessage.classList.remove('hidden');
    dom.createMindmapMessage.textContent = '正在發佈腦圖任務...';

    try {
      const selectedClass = dom.mmTaskClassSelect.value === '__custom__'
        ? dom.mmTaskClassInput.value.trim()
        : dom.mmTaskClassSelect.value;

      const templateData = Mindmap.buildTreeFromSkeleton(
        dom.mmTaskRootInput.value || dom.mmTaskTitleInput.value,
        dom.mmTaskBranchesInput.value
      );

      const created = await Storage.createMindmapTask({
        title: dom.mmTaskTitleInput.value,
        description: dom.mmTaskDescInput.value,
        className: selectedClass,
        templateData,
        validDays: Number(dom.mmTaskValidDaysSelect.value),
      });

      closeCreateMindmapModal();
      state.teacherSubTab = 'mindmaps';
      dom.teacherSubTabs.querySelectorAll('.seg-btn').forEach((b) =>
        b.classList.toggle('active', b.dataset.teacherTab === 'mindmaps')
      );
      await renderTeacherView();
      openMindmapTaskDetail(created.id);
    } catch (err) {
      dom.createMindmapMessage.textContent = '❌ 發佈失敗：' + (err.message || '請確認已執行腦圖資料表 SQL');
    } finally {
      dom.submitCreateMindmapBtn.disabled = false;
    }
  });

  function paintGradeSelectPills() {
    dom.mmGradeSelectPills.querySelectorAll('button[data-grade]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.grade === state.gradingSelectedGrade);
    });
  }

  function openStudentMindmapPreview(sub) {
    if (!sub || !Mindmap) return;
    state.gradingSubmissionId = sub.id;
    state.gradingSelectedGrade = sub.teacher_grade || '';
    dom.mmGradeStudentTitle.textContent = `${sub.student_no ? sub.student_no + '號 ' : ''}${sub.student_name} 的腦圖作品`;
    dom.mmGradeStudentMeta.textContent = `節點數：${sub.node_count || 1} · 提交時間：${formatDateShort(sub.updated_at || sub.submitted_at)}`;
    dom.mmGradeCommentInput.value = sub.teacher_comment || '';
    dom.mmGradeMessage.classList.add('hidden');
    paintGradeSelectPills();
    dom.mmGradeWorkspace.classList.remove('hidden');

    if (!mmPreviewInstance) {
      mmPreviewInstance = Mindmap.createInstance(dom.mmPreviewContainer, {
        readOnly: true,
        layout: 'balanced',
      });
    }
    mmPreviewInstance.setData(sub.map_data || Mindmap.createDefaultTree(), true);
    window.setTimeout(() => { if (mmPreviewInstance) mmPreviewInstance.fitToView(); }, 50);
  }

  function openMindmapTaskDetail(taskId) {
    const task = state.teacherMindmapTasksCache.find((t) => String(t.id) === String(taskId));
    if (!task) return;
    state.detailMindmapTaskId = task.id;
    state.gradingSubmissionId = null;
    dom.mmGradeWorkspace.classList.add('hidden');

    dom.mmDetailBadge.textContent = `${task.class_name} · 腦圖任務`;
    dom.mmDetailTitle.textContent = task.title;
    dom.mmDetailBigCode.textContent = task.code;

    const subs = task.submissions || [];
    dom.mmDetailSubCount.textContent = String(subs.length);
    dom.mmDetailSubsEmpty.classList.toggle('hidden', subs.length > 0);

    dom.mmDetailSubsBody.innerHTML = subs
      .map((s) => {
        const gChip = s.teacher_grade
          ? `<span class="grade-chip ${s.teacher_grade === 'S' || s.teacher_grade === 'A' ? 'gold' : (s.teacher_grade === '待加強' ? 'danger' : 'green')}">${escapeHtml(s.teacher_grade)}</span>`
          : '<span class="grade-chip muted">未批改</span>';
        return `
          <tr>
            <td class="mono">${escapeHtml(s.student_no || '-')}</td>
            <td><strong>${escapeHtml(s.student_name)}</strong></td>
            <td class="mono">${s.node_count || 1} 個</td>
            <td>${gChip}</td>
            <td>${escapeHtml(s.teacher_comment || '-')}</td>
            <td>${escapeHtml(formatDateShort(s.updated_at || s.submitted_at))}</td>
            <td>
              <div class="admin-row-actions">
                <button type="button" class="ghost-btn accent-ghost tiny-btn" data-mm-grade-sub="${escapeHtml(s.id)}">👁️ 檢視／批改</button>
                <button type="button" class="ghost-btn danger-ghost tiny-btn" data-mm-del-sub="${escapeHtml(s.id)}">刪除</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    // 計算尚未繳交的同班學生
    const classRoster = state.teacherStudentsCache.filter((s) => s.className === task.class_name);
    const submittedNames = new Set(subs.map((s) => (s.student_name || '').trim().toLowerCase()));
    const submittedIds = new Set(subs.map((s) => s.student_id).filter(Boolean));
    const unsubmitted = classRoster.filter(
      (s) => !submittedIds.has(s.id) && !submittedNames.has((s.displayName || '').trim().toLowerCase())
    );

    dom.mmDetailUnsubSection.classList.toggle('hidden', classRoster.length === 0);
    dom.mmDetailUnsubCount.textContent = String(unsubmitted.length);
    if (unsubmitted.length === 0) {
      dom.mmDetailUnsubList.innerHTML = '<span style="color:var(--correct);font-weight:700;">🎉 全班皆已繳交腦圖作品！</span>';
    } else {
      dom.mmDetailUnsubList.innerHTML = unsubmitted
        .map((s) => {
          const noPrefix = s.studentNo ? `${escapeHtml(s.studentNo)}號 ` : '';
          return `<span class="unsub-chip">${noPrefix}${escapeHtml(s.displayName)}</span>`;
        })
        .join('');
    }

    dom.mindmapDetailModal.classList.remove('hidden');
  }

  dom.teacherMindmapList.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-mm-act]');
    if (!btn) return;
    const act = btn.dataset.mmAct;
    const id = btn.dataset.id;

    if (act === 'detail') {
      openMindmapTaskDetail(id);
    } else if (act === 'link') {
      copyTextFeedback(btn, buildMindmapShareLink(btn.dataset.code), '✓ 已複製連結');
    } else if (act === 'csv') {
      const task = state.teacherMindmapTasksCache.find((t) => String(t.id) === String(id));
      if (task) Storage.exportMindmapSubmissionsCsv(task);
    } else if (act === 'toggle') {
      const task = state.teacherMindmapTasksCache.find((t) => String(t.id) === String(id));
      if (task) {
        await Storage.toggleMindmapTaskActive(id, !task.is_active);
        renderTeacherView();
      }
    } else if (act === 'delete') {
      if (confirm('確定要刪除此腦圖任務與所有學生已繳交的作品嗎？')) {
        await Storage.deleteMindmapTask(id);
        renderTeacherView();
      }
    }
  });

  dom.closeMmDetailModal.addEventListener('click', () => {
    dom.mindmapDetailModal.classList.add('hidden');
  });

  dom.mmCopyCodeBtn.addEventListener('click', () => {
    copyTextFeedback(dom.mmCopyCodeBtn, dom.mmDetailBigCode.textContent.trim(), '✓ 已複製代碼');
  });

  dom.mmCopyShareLinkBtn.addEventListener('click', () => {
    copyTextFeedback(dom.mmCopyShareLinkBtn, buildMindmapShareLink(dom.mmDetailBigCode.textContent.trim()), '✓ 已複製直達連結');
  });

  dom.mmExportCsvBtn.addEventListener('click', () => {
    const task = state.teacherMindmapTasksCache.find((t) => String(t.id) === String(state.detailMindmapTaskId));
    if (task) Storage.exportMindmapSubmissionsCsv(task);
  });

  dom.mmDetailSubsBody.addEventListener('click', async (e) => {
    const gradeBtn = e.target.closest('button[data-mm-grade-sub]');
    if (gradeBtn) {
      const task = state.teacherMindmapTasksCache.find((t) => String(t.id) === String(state.detailMindmapTaskId));
      const sub = task && (task.submissions || []).find((s) => String(s.id) === String(gradeBtn.dataset.mmGradeSub));
      if (sub) openStudentMindmapPreview(sub);
      return;
    }
    const delBtn = e.target.closest('button[data-mm-del-sub]');
    if (delBtn) {
      if (!confirm('確定要刪除這位學生的腦圖繳交紀錄嗎？')) return;
      await Storage.deleteMindmapSubmission(delBtn.dataset.mmDelSub);
      await renderTeacherView();
      openMindmapTaskDetail(state.detailMindmapTaskId);
    }
  });

  dom.mmPreviewFitBtn.addEventListener('click', () => {
    if (mmPreviewInstance) mmPreviewInstance.fitToView();
  });

  dom.mmPreviewDownloadBtn.addEventListener('click', () => {
    if (!mmPreviewInstance) return;
    const task = state.teacherMindmapTasksCache.find((t) => String(t.id) === String(state.detailMindmapTaskId));
    const sub = task && (task.submissions || []).find((s) => String(s.id) === String(state.gradingSubmissionId));
    const fname = `TypeFlow_腦圖_${task ? task.class_name : ''}_${sub ? sub.student_name : '作品'}`;
    const footer = `${task ? task.title : ''} · ${sub ? sub.student_name : ''}`;
    mmPreviewInstance.exportPng(fname, footer);
  });

  dom.mmClosePreviewBtn.addEventListener('click', () => {
    dom.mmGradeWorkspace.classList.add('hidden');
  });

  dom.mmGradeSelectPills.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-grade]');
    if (!btn) return;
    state.gradingSelectedGrade = btn.dataset.grade;
    paintGradeSelectPills();
  });

  dom.mmGradeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.gradingSubmissionId) return;
    dom.mmSaveGradeBtn.disabled = true;
    dom.mmGradeMessage.classList.remove('hidden');
    dom.mmGradeMessage.textContent = '正在儲存批改結果...';
    try {
      await Storage.gradeMindmapSubmission(
        state.gradingSubmissionId,
        state.gradingSelectedGrade,
        dom.mmGradeCommentInput.value
      );
      await renderTeacherView();
      const keptSubId = state.gradingSubmissionId;
      openMindmapTaskDetail(state.detailMindmapTaskId);
      const task = state.teacherMindmapTasksCache.find((t) => String(t.id) === String(state.detailMindmapTaskId));
      const updatedSub = task && (task.submissions || []).find((s) => String(s.id) === String(keptSubId));
      if (updatedSub) {
        openStudentMindmapPreview(updatedSub);
        dom.mmGradeMessage.classList.remove('hidden');
        dom.mmGradeMessage.textContent = '✅ 已儲存等第與評語！';
      }
    } catch (err) {
      dom.mmGradeMessage.textContent = '❌ 儲存失敗：' + (err.message || '請稍後再試');
    } finally {
      dom.mmSaveGradeBtn.disabled = false;
    }
  });

  // ======================== 啟動初始化 ========================
  async function bootstrap() {
    applyPrefs();
    await Storage.init();

    // 若網址帶有 ?code=123456 或 ?mmcode=123456 且尚未登入，直接以訪客進入對應頁面
    const params = new URLSearchParams(window.location.search);
    const urlCode = params.get('code');
    const urlMmCode = params.get('mmcode');
    if (!Storage.isLoggedIn() && urlMmCode && /^[0-9]{6}$/.test(urlMmCode.trim())) {
      Storage.enterGuestMode();
      enterAuthenticatedApp('mindmap');
      return;
    }
    if (!Storage.isLoggedIn() && urlCode && /^[0-9]{6}$/.test(urlCode.trim())) {
      Storage.enterGuestMode();
      enterAuthenticatedApp('classroom');
      return;
    }

    if (Storage.isLoggedIn()) {
      enterAuthenticatedApp();
    } else {
      showAuthGate();
    }
  }

  bootstrap();
})();
