/**
 * 國立宜蘭大學學生會社務部系統 — Google Apps Script 無伺服器後端
 * 對應規格書：SYSTEM_REQUIREMENTS_社務部系統需求規格書.md & AGENT_SPEC_免費社務網站架構.md
 *
 * 初次使用步驟：
 * 1. 將本檔案貼入 Google Sheets（ID: 1h8t8Jp9lt8Eftvt722qE_8kC7A1J7D_LH-SaHEMLRgo）的「擴充功能 -> Apps Script」。
 * 2. 在上方函式選單選擇 `setupSystem` 並點擊「執行」（首次會要求授權 Sheets / Drive / Docs / Calendar / Mail / ScriptApp）。
 * 3. 點擊右上角「部署 -> 新增部署作業 -> 網頁應用程式」：
 *    - 執行身分：我（公用 Gmail）
 *    - 誰可以存取：所有人
 * 4. 複製部署後的網頁應用程式網址（.../exec），提供給前端設定。
 */

// ==================== 基本設定與預設值 ====================
const DEFAULTS = {
  SPREADSHEET_ID: '1h8t8Jp9lt8Eftvt722qE_8kC7A1J7D_LH-SaHEMLRgo',
  OAUTH_CLIENT_ID: '441315557170-9o45a0u61tv4og9oim5vb87ksvlplkog.apps.googleusercontent.com',
  GITHUB_OWNER: 'wesleyweng0123',
  GITHUB_REPO: 'NIUSG-CLUB-TEST-',
  DEPLOY_COOLDOWN_MS: 6 * 60 * 1000, // 6 分鐘冷卻鎖
  RETENTION_DAYS: 180 // 6 個月 (180 天) 自動清理
};

const SHEETS = {
  WHITELIST: 'Whitelist',
  ADMIN_WHITELIST: 'Admin_Whitelist',
  ACCOUNT_REQUESTS: 'Account_Requests',
  SUBSIDY_APPS: 'Subsidy_Apps',
  EQUIPMENT_INVENTORY: 'Equipment_Inventory',
  EQUIPMENT_LOANS: 'Equipment_Loans',
  CLUBS_PROFILE: 'Clubs_Profile',
  CLUB_EVENTS: 'Club_Events',
  CONSULTATIONS: 'Consultations',
  EMAIL_QUEUE: 'Email_Queue',
  SYSTEM_SETTINGS: 'System_Settings',
  MEMBERSHIP_FEES: 'Membership_Fees'
};

function getProp_(key, fallback) {
  const val = PropertiesService.getScriptProperties().getProperty(key);
  return val !== null && val !== '' ? val : (fallback !== undefined ? fallback : '');
}

function setProp_(key, val) {
  PropertiesService.getScriptProperties().setProperty(key, String(val));
}

function getSpreadsheet_() {
  return SpreadsheetApp.openById(getProp_('SPREADSHEET_ID', DEFAULTS.SPREADSHEET_ID));
}

// ==================== 一鍵系統初始化 ====================
/**
 * 一鍵建立 10 個試算表分頁、Google Drive 專屬資料夾、補助申請單 Docs 範本、共用日曆與定期排程觸發器。
 * 可重複執行（已存在之資源會略過不覆蓋）。
 */
function setupSystem() {
  const ss = getSpreadsheet_();
  const ownerEmail = Session.getEffectiveUser().getEmail();

  // 1. 建立 10 個資料表分頁與標題列
  const schema = {
    [SHEETS.WHITELIST]: ['club_id', 'club_name', 'email', 'masked_email', 'status', 'updated_at'],
    [SHEETS.ADMIN_WHITELIST]: ['email', 'name', 'role'],
    [SHEETS.ACCOUNT_REQUESTS]: ['req_id', 'club_name', 'email', 'applicant', 'phone', 'note', 'status', 'reviewed_at', 'created_at'],
    [SHEETS.SUBSIDY_APPS]: ['app_id', 'club_id', 'club_name', 'title', 'event_date', 'total_amount', 'budget_json', 'pdf_file_id', 'pdf_url', 'pdf_created_at', 'apply_status', 'reimburse_status', 'is_closed', 'admin_note', 'created_at', 'updated_at'],
    [SHEETS.EQUIPMENT_INVENTORY]: ['equip_id', 'name', 'total_qty', 'note'],
    [SHEETS.EQUIPMENT_LOANS]: ['loan_id', 'club_id', 'club_name', 'equip_id', 'equip_name', 'qty', 'borrow_date', 'return_date', 'purpose', 'status', 'admin_note', 'created_at', 'updated_at'],
    [SHEETS.CLUBS_PROFILE]: ['club_id', 'club_name', 'category', 'intro', 'logo_drive_id', 'links_json', 'updated_at'],
    [SHEETS.CLUB_EVENTS]: ['event_id', 'club_id', 'club_name', 'title', 'event_date', 'location', 'desc', 'image_drive_id', 'created_at'],
    [SHEETS.CONSULTATIONS]: ['consult_id', 'queue_no', 'type', 'club_or_name', 'email', 'phone', 'topic', 'slot_1', 'slot_2', 'slot_3', 'slot_4', 'slot_5', 'confirmed_slot', 'calendar_event_id', 'status', 'admin_note', 'created_at'],
    [SHEETS.EMAIL_QUEUE]: ['mail_id', 'to', 'subject', 'body', 'status', 'sent_at', 'created_at'],
    [SHEETS.SYSTEM_SETTINGS]: ['setting_key', 'setting_value', 'updated_at'],
    [SHEETS.MEMBERSHIP_FEES]: ['student_id', 'name', 'dept', 'grade', 'fee', 'card_issued', 'updated_at']
  };

  Object.keys(schema).forEach(function (name) {
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(schema[name]);
      sheet.setFrozenRows(1);
    }
  });

  // 自動將腳本擁有者加入 Admin_Whitelist（若尚未有管理員）
  const adminSheet = ss.getSheetByName(SHEETS.ADMIN_WHITELIST);
  if (adminSheet.getLastRow() <= 1 && ownerEmail) {
    adminSheet.appendRow([ownerEmail.toLowerCase(), '系統主管理員', 'super_admin']);
  }

  // 自動建立範例器材庫存（若為空）
  const invSheet = ss.getSheetByName(SHEETS.EQUIPMENT_INVENTORY);
  if (invSheet.getLastRow() <= 1) {
    invSheet.appendRow(['EQ-001', '工業用延長線 (15米)', 10, '附捲線盤']);
    invSheet.appendRow(['EQ-002', '折疊長桌 (180cm)', 8, '社博與攤位適用']);
    invSheet.appendRow(['EQ-003', '攜帶式無線擴音機', 4, '附無線麥克風2支']);
  }

  // 2. 建立 Google Drive 根資料夾與子資料夾
  const rootFolder = getOrCreateFolder_(getProp_('DRIVE_ROOT_FOLDER_ID'), 'NIU_SA_社務部系統檔案', null);
  setProp_('DRIVE_ROOT_FOLDER_ID', rootFolder.getId());

  const bulletinFolder = getOrCreateFolder_(getProp_('DRIVE_BULLETIN_FOLDER_ID'), '01_公布欄公開資料夾', rootFolder);
  bulletinFolder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  setProp_('DRIVE_BULLETIN_FOLDER_ID', bulletinFolder.getId());

  const pdfFolder = getOrCreateFolder_(getProp_('DRIVE_PDF_FOLDER_ID'), '02_補助經費PDF輸出(180天清理)', rootFolder);
  pdfFolder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  setProp_('DRIVE_PDF_FOLDER_ID', pdfFolder.getId());

  const imgFolder = getOrCreateFolder_(getProp_('DRIVE_IMAGES_FOLDER_ID'), '03_社團圖片上傳', rootFolder);
  imgFolder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  setProp_('DRIVE_IMAGES_FOLDER_ID', imgFolder.getId());

  // 3. 建立補助經費申請單 Google Docs 範本
  let templateId = getProp_('SUBSIDY_TEMPLATE_DOC_ID');
  let templateValid = false;
  if (templateId) {
    try {
      DriveApp.getFileById(templateId);
      templateValid = true;
    } catch (e) {}
  }
  if (!templateValid) {
    const doc = DocumentApp.create('補助經費申請單範本');
    const body = doc.getBody();
    body.appendParagraph('國立宜蘭大學學生會社務部 — 社團活動補助經費申請單')
      .setHeading(DocumentApp.ParagraphHeading.HEADING1)
      .setAlignment(DocumentApp.HorizontalAlignment.CENTER);
    body.appendParagraph('申請案號：{{app_id}}　　申請日期：{{created_at}}');
    body.appendParagraph('申請社團：{{club_name}} ({{club_id}})');
    body.appendParagraph('活動名稱：{{title}}');
    body.appendParagraph('活動日期：{{event_date}}');
    body.appendParagraph('申請補助總金額：新台幣 {{total_amount}} 元整');
    body.appendParagraph('');
    body.appendParagraph('經費預算明細表：').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    body.appendTable([
      ['項目名稱', '單價 (元)', '數量', '小計 (元)', '備註']
    ]);
    body.appendParagraph('');
    body.appendParagraph('社團負責人簽章：＿＿＿＿＿＿＿＿　　社務部審核簽章：＿＿＿＿＿＿＿＿');
    doc.saveAndClose();

    const docFile = DriveApp.getFileById(doc.getId());
    docFile.moveTo(rootFolder);
    templateId = doc.getId();
    setProp_('SUBSIDY_TEMPLATE_DOC_ID', templateId);
  }

  // 4. 建立共用諮詢預約 Google Calendar
  let calId = getProp_('CALENDAR_ID');
  let calValid = false;
  if (calId) {
    try {
      if (CalendarApp.getCalendarById(calId)) calValid = true;
    } catch (e) {}
  }
  if (!calValid) {
    const existingCals = CalendarApp.getCalendarsByName('社務部諮詢預約');
    const cal = existingCals.length > 0
      ? existingCals[0]
      : CalendarApp.createCalendar('社務部諮詢預約', { timeZone: 'Asia/Taipei' });
    calId = cal.getId();
    setProp_('CALENDAR_ID', calId);
  }

  // 5. 寫入基本設定與通知信箱
  setProp_('SPREADSHEET_ID', DEFAULTS.SPREADSHEET_ID);
  setProp_('OAUTH_CLIENT_ID', DEFAULTS.OAUTH_CLIENT_ID);
  setProp_('GITHUB_OWNER', DEFAULTS.GITHUB_OWNER);
  setProp_('GITHUB_REPO', DEFAULTS.GITHUB_REPO);
  if (!getProp_('ADMIN_NOTIFY_EMAIL') && ownerEmail) {
    setProp_('ADMIN_NOTIFY_EMAIL', ownerEmail);
  }

  // 6. 安裝定期排程觸發器（冪等，不重複建立）
  ensureTrigger_('dailyMaintenance', 'daily');
  ensureTrigger_('processDeployQueue', 'every5Minutes');

  const summary = {
    spreadsheetId: ss.getId(),
    rootFolderId: rootFolder.getId(),
    bulletinFolderId: bulletinFolder.getId(),
    pdfFolderId: pdfFolder.getId(),
    imagesFolderId: imgFolder.getId(),
    subsidyTemplateDocId: templateId,
    calendarId: calId,
    adminEmail: getProp_('ADMIN_NOTIFY_EMAIL')
  };
  Logger.log('=== 系統初始化完成 ===\n' + JSON.stringify(summary, null, 2));
  return summary;
}

function getOrCreateFolder_(existingId, name, parentFolder) {
  if (existingId) {
    try {
      const f = DriveApp.getFolderById(existingId);
      if (!f.isTrashed()) return f;
    } catch (e) {}
  }
  const search = parentFolder ? parentFolder.getFoldersByName(name) : DriveApp.getFoldersByName(name);
  if (search.hasNext()) return search.next();
  return parentFolder ? parentFolder.createFolder(name) : DriveApp.createFolder(name);
}

function ensureTrigger_(handlerName, schedule) {
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === handlerName) return;
  }
  if (schedule === 'daily') {
    ScriptApp.newTrigger(handlerName).timeBased().everyDays(1).atHour(3).create();
  } else if (schedule === 'every5Minutes') {
    ScriptApp.newTrigger(handlerName).timeBased().everyMinutes(5).create();
  }
}

// ==================== HTTP 進入點 ====================
function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'health';
  try {
    if (action === 'health') {
      return jsonOut_({
        ok: true,
        service: 'NIU-SA-Club-Portal GAS Backend',
        timestamp: new Date().toISOString(),
        bulletinFolderId: getProp_('DRIVE_BULLETIN_FOLDER_ID')
      });
    }
    if (action === 'exportPublicData') {
      // 供 GitHub Actions 建置靜態 JSON 使用（嚴格不含任何未隱碼個資）
      return jsonOut_({
        ok: true,
        generatedAt: new Date().toISOString(),
        bulletinFolderId: getProp_('DRIVE_BULLETIN_FOLDER_ID'),
        consultationNotice: getSetting_('consultation_notice', ''),
        membershipTerm: getSetting_('membership_term', '115學年度'),
        bookedConsultSlots: getPublicBookedConsultSlots_(),
        whitelist: getPublicWhitelist_(),
        clubs: getPublicClubs_(),
        events: getPublicEvents_()
      });
    }
    return jsonOut_({ ok: false, error: 'Unknown GET action: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: err.message });
  }
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOut_({ ok: false, error: 'Empty request body' });
    }
    const req = JSON.parse(e.postData.contents);
    const action = req.action;
    const payload = req.payload || {};
    const idToken = req.idToken || '';

    // 公開端點（免登入）
    if (action === 'getPublicConfig') {
      return jsonOut_({
        ok: true,
        bulletinFolderId: getProp_('DRIVE_BULLETIN_FOLDER_ID'),
        consultationNotice: getSetting_('consultation_notice', ''),
        membershipTerm: getSetting_('membership_term', '115學年度'),
        bookedConsultSlots: getPublicBookedConsultSlots_(),
        whitelist: getPublicWhitelist_()
      });
    }
    if (action === 'submitAccountRequest') {
      return jsonOut_(submitAccountRequest_(payload));
    }
    if (action === 'submitFoundingConsultation') {
      return jsonOut_(submitConsultation_(payload, null, 'founding'));
    }

    // 以下端點皆須驗證 Google ID Token
    const user = verifyIdToken_(idToken);
    if (!user.ok) {
      return jsonOut_({ ok: false, error: user.error, code: 'UNAUTHORIZED' });
    }

    if (action === 'queryMyMembershipFee') {
      return jsonOut_(queryMyMembershipFee_(user.email));
    }

    if (action === 'whoami') {
      if (!user.isAdmin && !user.club) {
        return jsonOut_({
          ok: false,
          code: 'FORBIDDEN_NOT_REGISTERED',
          error: '拒絕登入：您的 Google 帳號（' + user.email + '）未登記於社團白名單或社務部管理員名單。若您代表社團請先至「帳號申請」頁面提交申請；創社諮詢與公開頁面免登入即可使用。'
        });
      }
      return jsonOut_({ ok: true, user: user });
    }

    // 社團白名單端點（僅限已登記之社團帳號；管理員請至 /admin 管理全校社團與活動）
    const requireClub = function () {
      if (!user.club) {
        throw new Error('此功能僅限已登記之社團帳號使用；社務部管理員請至「管理後台」管理社團與活動。');
      }
      return user.club;
    };

    const requireAdmin = function () {
      if (!user.isAdmin) {
        throw new Error('權限不足：僅限社務部管理員存取。');
      }
    };

    switch (action) {
      // --- 模組二：補助經費 ---
      case 'submitSubsidyApp':
        return jsonOut_(submitSubsidyApp_(payload, requireClub()));
      case 'listMySubsidies':
        return jsonOut_(listMySubsidies_(requireClub()));

      // --- 模組三：器材借用 ---
      case 'queryEquipmentAvailability':
        requireClub();
        return jsonOut_(queryEquipmentAvailability_(payload.startDate, payload.endDate));
      case 'submitEquipmentLoan':
        return jsonOut_(submitEquipmentLoan_(payload, requireClub()));
      case 'listMyLoans':
        return jsonOut_(listMyLoans_(requireClub()));

      // --- 模組四：社團簡介與活動 ---
      case 'getMyClubData':
        return jsonOut_(getMyClubData_(requireClub()));
      case 'updateMyClubProfile':
        return jsonOut_(updateMyClubProfile_(payload, requireClub()));
      case 'saveMyClubEvent':
        return jsonOut_(saveMyClubEvent_(payload, requireClub()));
      case 'deleteMyClubEvent':
        return jsonOut_(deleteMyClubEvent_(payload.event_id, requireClub()));
      case 'triggerSiteDeploy':
        requireClub();
        return jsonOut_(triggerSiteDeploy_('club_update'));

      // --- 模組五：行政諮詢 ---
      case 'submitAdminConsultation':
        return jsonOut_(submitConsultation_(payload, requireClub(), 'admin', user.email));
      case 'listMyConsultations':
        requireClub();
        return jsonOut_(listMyConsultations_(user.email));

      // --- 社務部管理後台 (/admin) ---
      case 'adminGetDashboard':
        requireAdmin();
        return jsonOut_(adminGetDashboard_());
      case 'adminReviewAccountRequest':
        requireAdmin();
        return jsonOut_(adminReviewAccountRequest_(payload));
      case 'adminUpdateSubsidyStatus':
        requireAdmin();
        return jsonOut_(adminUpdateSubsidyStatus_(payload));
      case 'adminReviewLoan':
        requireAdmin();
        return jsonOut_(adminReviewLoan_(payload));
      case 'adminSaveEquipment':
        requireAdmin();
        return jsonOut_(adminSaveEquipment_(payload));
      case 'adminConfirmConsultation':
        requireAdmin();
        return jsonOut_(adminConfirmConsultation_(payload));
      case 'adminAddCalendarEvent':
        requireAdmin();
        return jsonOut_(adminAddCalendarEvent_(payload));
      case 'adminAddCalendarEventsBatch':
        requireAdmin();
        return jsonOut_(adminAddCalendarEventsBatch_(payload));
      case 'adminDeleteCalendarEvent':
        requireAdmin();
        return jsonOut_(adminDeleteCalendarEvent_(payload));
      case 'adminUpdateClub':
        requireAdmin();
        return jsonOut_(adminUpdateClub_(payload));
      case 'adminUpdateClubEvent':
        requireAdmin();
        return jsonOut_(adminUpdateClubEvent_(payload));
      case 'adminDeleteClubEvent':
        requireAdmin();
        return jsonOut_(adminDeleteClubEvent_(payload));
      case 'adminUpdateSettings':
        requireAdmin();
        return jsonOut_(adminUpdateSettings_(payload));
      case 'adminTriggerSiteDeploy':
        requireAdmin();
        return jsonOut_(triggerSiteDeploy_('admin_club_manage'));
      case 'adminTriggerNotionSync':
        requireAdmin();
        return jsonOut_(triggerSiteDeploy_('notion_sync'));
      case 'adminGetSystemUsage':
        requireAdmin();
        return jsonOut_(adminGetSystemUsage_());
      case 'adminAddAdmin':
        requireAdmin();
        return jsonOut_(adminAddAdmin_(payload));
      case 'adminRemoveAdmin':
        requireAdmin();
        return jsonOut_(adminRemoveAdmin_(payload, user.email));
      case 'adminCleanupSheets':
        requireAdmin();
        return jsonOut_(adminCleanupSheets_(payload));

      // --- 學生會費與宜大卡查詢管理 (/membership) ---
      case 'adminListMemberships':
        requireAdmin();
        return jsonOut_(adminListMemberships_());
      case 'adminUpsertMembership':
        requireAdmin();
        return jsonOut_(adminUpsertMembership_(payload));
      case 'adminToggleMembershipCard':
        requireAdmin();
        return jsonOut_(adminToggleMembershipCard_(payload));
      case 'adminRemoveMembership':
        requireAdmin();
        return jsonOut_(adminRemoveMembership_(payload));
      case 'adminImportMemberships':
        requireAdmin();
        return jsonOut_(adminImportMemberships_(payload));
      case 'adminUpdateMembershipTerm':
        requireAdmin();
        return jsonOut_(adminUpdateMembershipTerm_(payload));

      default:
        return jsonOut_({ ok: false, error: 'Unknown action: ' + action });
    }
  } catch (err) {
    return jsonOut_({ ok: false, error: err.message || String(err) });
  }
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ==================== JWT 身分驗證與白名單查詢 ====================
function verifyIdToken_(idToken) {
  if (!idToken) return { ok: false, error: '缺少登入憑證 (idToken)' };
  const expectedAud = getProp_('OAUTH_CLIENT_ID', DEFAULTS.OAUTH_CLIENT_ID);
  recordUrlFetch_(1);
  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), {
    muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) {
    return { ok: false, error: '登入憑證無效或已過期，請重新登入。' };
  }
  const info = JSON.parse(res.getContentText());
  if (info.aud !== expectedAud) {
    return { ok: false, error: '無效的 OAuth Client ID (aud 不符)。' };
  }
  if (info.iss !== 'https://accounts.google.com' && info.iss !== 'accounts.google.com') {
    return { ok: false, error: '無效的登入憑證簽發者 (iss 不符)。' };
  }
  if (!info.exp || Number(info.exp) * 1000 <= Date.now()) {
    return { ok: false, error: '登入憑證已過期，請重新登入。' };
  }
  if (String(info.email_verified) !== 'true') {
    return { ok: false, error: '此 Google 帳號信箱尚未驗證。' };
  }
  const email = String(info.email || '').trim().toLowerCase();

  const admins = readSheetObjects_(SHEETS.ADMIN_WHITELIST);
  const adminRow = admins.find(function (r) {
    return String(r.email || '').trim().toLowerCase() === email;
  });

  const clubs = readSheetObjects_(SHEETS.WHITELIST);
  const clubRow = clubs.find(function (r) {
    return String(r.email || '').trim().toLowerCase() === email && String(r.status || '').toLowerCase() === 'active';
  });

  return {
    ok: true,
    email: email,
    name: info.name || email,
    picture: info.picture || '',
    isAdmin: !!adminRow,
    adminRole: adminRow ? adminRow.role : null,
    club: clubRow ? { club_id: clubRow.club_id, club_name: clubRow.club_name } : null
  };
}

function maskEmail_(email) {
  const parts = String(email || '').trim().split('@');
  if (parts.length !== 2) return '***';
  const local = parts[0];
  const domain = parts[1];
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return visible + '***@' + domain;
}

// ==================== 模組一：帳號申請與白名單 ====================
function getPublicWhitelist_() {
  const rows = readSheetObjects_(SHEETS.WHITELIST);
  return rows
    .filter(function (r) { return String(r.status || '').toLowerCase() === 'active'; })
    .map(function (r) {
      return {
        club_id: r.club_id,
        club_name: r.club_name,
        masked_email: r.masked_email || maskEmail_(r.email),
        updated_at: r.updated_at
      };
    });
}

function submitAccountRequest_(payload) {
  if (payload.website_hp) {
    return { ok: true, message: '申請已送出' }; // Honeypot 靜默擋下機器人
  }
  const clubName = String(payload.club_name || '').trim();
  const email = String(payload.email || '').trim().toLowerCase();
  const applicant = String(payload.applicant || '').trim();
  const phone = String(payload.phone || '').trim();
  const note = String(payload.note || '').trim();

  if (!clubName || !email || !applicant) {
    throw new Error('請填寫完整社團名稱、欲綁定 Google Email 與申請人姓名。');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    enforcePublicRateLimit_('public_account_req', 20, 50);

    const existing = readSheetObjects_(SHEETS.ACCOUNT_REQUESTS);
    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const dupPending = existing.some(function (r) {
      return String(r.status || '').toLowerCase() === 'pending' &&
        (String(r.email || '').toLowerCase() === email || String(r.club_name || '').trim() === clubName);
    });
    if (dupPending) {
      throw new Error('該社團或 Email 已有待審核的帳號申請，請勿重複送出。');
    }
    const recentSame = existing.some(function (r) {
      const createdMs = new Date(r.created_at).getTime();
      return !isNaN(createdMs) && createdMs > oneDayAgo &&
        (String(r.email || '').toLowerCase() === email || String(r.club_name || '').trim() === clubName);
    });
    if (recentSame) {
      throw new Error('同一社團或 Email 24 小時內限提交一次帳號申請，請稍後再試。');
    }

    const sheet = getSpreadsheet_().getSheetByName(SHEETS.ACCOUNT_REQUESTS);
    const reqId = 'REQ-' + Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyyMMdd-HHmmss');
    const now = new Date().toISOString();
    sheet.appendRow([reqId, clubName, email, applicant, phone, note, 'pending', '', now]);

    notifyAdmin_('【新帳號申請】' + clubName, '社團：' + clubName + '\n申請綁定 Email：' + email + '\n申請人：' + applicant + '\n請至 /admin 後台比對校內社團管理系統後審核。');
    return { ok: true, req_id: reqId, message: '帳號申請已送出，待社務部人工比對校內系統後將寄發通知信。' };
  } finally {
    lock.releaseLock();
  }
}

function adminReviewAccountRequest_(payload) {
  const reqId = payload.req_id;
  const decision = payload.decision; // 'approved' | 'rejected'
  const reason = String(payload.reason || '').trim();

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const reqSheet = ss.getSheetByName(SHEETS.ACCOUNT_REQUESTS);
    const reqRows = readSheetObjects_(SHEETS.ACCOUNT_REQUESTS);
    const idx = reqRows.findIndex(function (r) { return r.req_id === reqId; });
    if (idx === -1) throw new Error('找不到申請案件：' + reqId);
    const req = reqRows[idx];
    if (String(req.status || '').toLowerCase() !== 'pending') {
      throw new Error('此帳號申請已審核完成（狀態：' + req.status + '），請勿重複操作。');
    }
    const now = new Date().toISOString();

    reqSheet.getRange(req._rowIndex, 7).setValue(decision);
    reqSheet.getRange(req._rowIndex, 8).setValue(now);

    if (decision === 'approved') {
      const wlSheet = ss.getSheetByName(SHEETS.WHITELIST);
      const wlRows = readSheetObjects_(SHEETS.WHITELIST);
      let clubId = '';
      // 維持每社團限綁定 1 個 Google 帳號：停用同名稱舊帳號
      for (let i = 0; i < wlRows.length; i++) {
        if (String(wlRows[i].club_name).trim() === String(req.club_name).trim()) {
          clubId = wlRows[i].club_id;
          wlSheet.getRange(wlRows[i]._rowIndex, 5).setValue('inactive');
          wlSheet.getRange(wlRows[i]._rowIndex, 6).setValue(now);
        }
      }
      if (!clubId) {
        const cpRowsAll = readSheetObjects_(SHEETS.CLUBS_PROFILE);
        clubId = nextPrefixedId_(wlRows.concat(cpRowsAll), 'club_id', 'CLUB-');
      }
      wlSheet.appendRow([clubId, req.club_name, req.email, maskEmail_(req.email), 'active', now]);

      // 同步確認 Clubs_Profile 有此社團基本資料列
      const cpRows = readSheetObjects_(SHEETS.CLUBS_PROFILE);
      if (!cpRows.some(function (c) { return c.club_id === clubId; })) {
        ss.getSheetByName(SHEETS.CLUBS_PROFILE).appendRow([clubId, req.club_name, '未分類', '', '', '{}', now]);
      }

      enqueueOrSendEmail_(
        req.email,
        '【宜大學生會社務部】系統帳號申請已核准',
        req.applicant + ' 您好：\n\n您代表「' + req.club_name + '」申請綁定的社務部系統帳號（' + req.email + '）已審核通過！\n現在可以使用此 Google 帳號登入社務部網站使用經費補助、器材借用與社團管理功能。'
      );
      triggerSiteDeploy_('whitelist_update');
    } else {
      enqueueOrSendEmail_(
        req.email,
        '【宜大學生會社務部】系統帳號申請審核結果通知',
        req.applicant + ' 您好：\n\n您代表「' + req.club_name + '」申請綁定的社務部系統帳號未通過審核。\n原因：' + (reason || '與校內社團管理系統登記信箱不符，請確認後重新申請。')
      );
    }
    return { ok: true, status: decision };
  } finally {
    lock.releaseLock();
  }
}

// ==================== 模組二：社團補助經費系統 ====================
function submitSubsidyApp_(payload, club) {
  const title = String(payload.title || '').trim();
  const eventDate = String(payload.event_date || '').trim();
  const budgetItems = Array.isArray(payload.budget_items) ? payload.budget_items : [];
  if (!title || !eventDate || budgetItems.length === 0) {
    throw new Error('請填寫活動名稱、日期與至少一筆預算明細。');
  }

  let totalAmount = 0;
  budgetItems.forEach(function (item) {
    const sub = Number(item.unit_price || 0) * Number(item.qty || 0);
    item.subtotal = sub;
    totalAmount += sub;
  });

  const now = new Date();
  const nowIso = now.toISOString();
  const dateStr = Utilities.formatDate(now, 'Asia/Taipei', 'yyyy-MM-dd');
  const appId = 'SUB-' + Utilities.formatDate(now, 'Asia/Taipei', 'yyyyMMdd-HHmmss');

  // 複製 Google Docs 範本套印並轉存 PDF
  const templateId = getProp_('SUBSIDY_TEMPLATE_DOC_ID');
  const pdfFolderId = getProp_('DRIVE_PDF_FOLDER_ID');
  let pdfFileId = '';
  let pdfUrl = '';

  if (templateId && pdfFolderId) {
    const tempFile = DriveApp.getFileById(templateId).makeCopy(appId + '_' + club.club_name + '_temp');
    const doc = DocumentApp.openById(tempFile.getId());
    const body = doc.getBody();
    body.replaceText('\\{\\{app_id\\}\\}', appId);
    body.replaceText('\\{\\{created_at\\}\\}', dateStr);
    body.replaceText('\\{\\{club_name\\}\\}', club.club_name);
    body.replaceText('\\{\\{club_id\\}\\}', club.club_id);
    body.replaceText('\\{\\{title\\}\\}', title);
    body.replaceText('\\{\\{event_date\\}\\}', eventDate);
    body.replaceText('\\{\\{total_amount\\}\\}', String(totalAmount));

    const tables = body.getTables();
    if (tables.length > 0) {
      const table = tables[0];
      budgetItems.forEach(function (item) {
        const row = table.appendTableRow();
        row.appendTableCell(String(item.name || ''));
        row.appendTableCell(String(item.unit_price || 0));
        row.appendTableCell(String(item.qty || 0));
        row.appendTableCell(String(item.subtotal || 0));
        row.appendTableCell(String(item.note || ''));
      });
    }
    doc.saveAndClose();

    const pdfBlob = tempFile.getAs('application/pdf').setName(appId + '_' + club.club_name + '_補助申請單.pdf');
    const pdfFile = DriveApp.getFolderById(pdfFolderId).createFile(pdfBlob);
    pdfFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    pdfFileId = pdfFile.getId();
    pdfUrl = pdfFile.getUrl();

    // 隨即刪除暫存的複製 Docs 檔
    tempFile.setTrashed(true);
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    getSpreadsheet_().getSheetByName(SHEETS.SUBSIDY_APPS).appendRow([
      appId, club.club_id, club.club_name, title, eventDate, totalAmount,
      JSON.stringify(budgetItems), pdfFileId, pdfUrl, nowIso,
      '待審核', '未核銷', '未結案', '', nowIso, nowIso
    ]);
  } finally {
    lock.releaseLock();
  }

  notifyAdmin_('【新補助經費申請】' + club.club_name + ' - ' + title, '案號：' + appId + '\n總金額：$' + totalAmount + '\nPDF：' + pdfUrl);
  return { ok: true, app_id: appId, total_amount: totalAmount, pdf_url: pdfUrl };
}

function listMySubsidies_(club) {
  const rows = readSheetObjects_(SHEETS.SUBSIDY_APPS);
  return {
    ok: true,
    items: rows.filter(function (r) { return r.club_id === club.club_id; }).reverse()
  };
}

function adminUpdateSubsidyStatus_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSpreadsheet_().getSheetByName(SHEETS.SUBSIDY_APPS);
    const rows = readSheetObjects_(SHEETS.SUBSIDY_APPS);
    const idx = rows.findIndex(function (r) { return r.app_id === payload.app_id; });
    if (idx === -1) throw new Error('找不到補助案件：' + payload.app_id);
    const row = rows[idx];
    const now = new Date().toISOString();

    if (payload.apply_status) sheet.getRange(row._rowIndex, 11).setValue(payload.apply_status);
    if (payload.reimburse_status) sheet.getRange(row._rowIndex, 12).setValue(payload.reimburse_status);
    if (payload.is_closed) sheet.getRange(row._rowIndex, 13).setValue(payload.is_closed);
    if (payload.admin_note !== undefined) sheet.getRange(row._rowIndex, 14).setValue(payload.admin_note);
    sheet.getRange(row._rowIndex, 16).setValue(now);

    const clubEmail = findClubEmail_(row.club_id);
    if (clubEmail) {
      enqueueOrSendEmail_(
        clubEmail,
        '【社務部補助經費狀態更新】' + row.title + ' (' + row.app_id + ')',
        row.club_name + ' 您好：\n\n貴社團的補助申請案件狀態已更新：\n- 申請審核：' + (payload.apply_status || row.apply_status) +
        '\n- 核銷狀態：' + (payload.reimburse_status || row.reimburse_status) +
        '\n- 結案顯示：' + (payload.is_closed || row.is_closed) +
        '\n- 審核備註：' + (payload.admin_note || row.admin_note || '無')
      );
    }
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

// ==================== 模組三：社團器材借用系統 ====================
function queryEquipmentAvailability_(startDate, endDate) {
  const inventory = readSheetObjects_(SHEETS.EQUIPMENT_INVENTORY);
  const loans = readSheetObjects_(SHEETS.EQUIPMENT_LOANS);
  const todayStr = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd');
  const qStart = startDate || todayStr;
  const qEnd = endDate || qStart;

  const result = inventory.map(function (eq) {
    const totalQty = Number(eq.total_qty || 0);
    let maxUsed = 0;
    let overdueHeld = 0;

    // 計算逾期未還（已過原定歸還日且未點歸還，視為持續佔用至今日以後含所有未來預約日）
    loans.forEach(function (loan) {
      if (loan.equip_id !== eq.equip_id) return;
      if (loan.status === 'rejected' || loan.status === 'returned') return;

      const qty = Number(loan.qty || 0);
      const bDate = String(loan.borrow_date).slice(0, 10);
      const rDate = String(loan.return_date).slice(0, 10);

      if (loan.status === 'approved' && rDate < todayStr) {
        // 逾期未歸還：只要查詢結束日 >= 今日，即持續佔用
        if (qEnd >= todayStr) {
          overdueHeld += qty;
        }
        return;
      }

      // 一般重疊檢查（pending 送出即暫扣、approved 持續佔用）
      if (bDate <= qEnd && rDate >= qStart) {
        maxUsed += qty;
      }
    });

    const usedTotal = maxUsed + overdueHeld;
    return {
      equip_id: eq.equip_id,
      name: eq.name,
      total_qty: totalQty,
      used_qty: usedTotal,
      overdue_held_qty: overdueHeld,
      available_qty: totalQty - usedTotal,
      note: eq.note
    };
  });

  return { ok: true, startDate: qStart, endDate: qEnd, items: result };
}

function submitEquipmentLoan_(payload, club) {
  const equipId = String(payload.equip_id || '').trim();
  const qty = Number(payload.qty || 0);
  const borrowDate = String(payload.borrow_date || '').slice(0, 10);
  const returnDate = String(payload.return_date || '').slice(0, 10);
  const purpose = String(payload.purpose || '').trim();

  if (!equipId || qty <= 0 || !borrowDate || !returnDate || borrowDate > returnDate) {
    throw new Error('請填寫正確的器材、數量與借出／預計歸還日期。');
  }

  // 強制防超借排隊鎖
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const avail = queryEquipmentAvailability_(borrowDate, returnDate);
    const eq = avail.items.find(function (i) { return i.equip_id === equipId; });
    if (!eq) throw new Error('找不到器材編號：' + equipId);
    if (eq.available_qty < qty) {
      throw new Error('庫存不足！「' + eq.name + '」於所選日期區間剩餘可借數量為 ' + eq.available_qty + '。');
    }

    const now = new Date().toISOString();
    const loanId = 'LOAN-' + Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyyMMdd-HHmmss');
    getSpreadsheet_().getSheetByName(SHEETS.EQUIPMENT_LOANS).appendRow([
      loanId, club.club_id, club.club_name, equipId, eq.name, qty,
      borrowDate, returnDate, purpose, 'pending', '', now, now
    ]);

    notifyAdmin_('【新器材借用預約】' + club.club_name, '借用單號：' + loanId + '\n器材：' + eq.name + ' x ' + qty + '\n日期：' + borrowDate + ' ~ ' + returnDate);
    return { ok: true, loan_id: loanId, message: '借用預約已送出並暫扣庫存，請靜候社務部審核。' };
  } finally {
    lock.releaseLock();
  }
}

function listMyLoans_(club) {
  const todayStr = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd');
  const rows = readSheetObjects_(SHEETS.EQUIPMENT_LOANS)
    .filter(function (r) { return r.club_id === club.club_id; })
    .map(function (r) {
      r.display_status = computeLoanDisplayStatus_(r, todayStr);
      return r;
    });
  return { ok: true, items: rows.reverse() };
}

function computeLoanDisplayStatus_(loan, todayStr) {
  if (loan.status === 'pending') return '待審核';
  if (loan.status === 'rejected') return '已駁回';
  if (loan.status === 'returned') return '已歸還';
  if (loan.status === 'approved') {
    const bDate = String(loan.borrow_date).slice(0, 10);
    const rDate = String(loan.return_date).slice(0, 10);
    if (rDate < todayStr) return '逾期未還';
    if (bDate <= todayStr) return '借出中';
    return '已核准';
  }
  return loan.status;
}

function adminReviewLoan_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheet = getSpreadsheet_().getSheetByName(SHEETS.EQUIPMENT_LOANS);
    const rows = readSheetObjects_(SHEETS.EQUIPMENT_LOANS);
    const idx = rows.findIndex(function (r) { return r.loan_id === payload.loan_id; });
    if (idx === -1) throw new Error('找不到器材借用紀錄：' + payload.loan_id);
    const row = rows[idx];
    if (String(row.status || '') === String(payload.status || '')) {
      throw new Error('此器材借用單狀態已更新為 ' + payload.status + '，請勿重複操作。');
    }
    const now = new Date().toISOString();

    sheet.getRange(row._rowIndex, 10).setValue(payload.status); // approved | rejected | returned
    if (payload.admin_note !== undefined) sheet.getRange(row._rowIndex, 11).setValue(payload.admin_note);
    sheet.getRange(row._rowIndex, 13).setValue(now);

    const clubEmail = findClubEmail_(row.club_id);
    if (clubEmail) {
      enqueueOrSendEmail_(
        clubEmail,
        '【社務部器材借用狀態更新】' + row.equip_name + ' (' + row.loan_id + ')',
        row.club_name + ' 您好：\n\n貴社團的器材借用單（' + row.equip_name + ' x ' + row.qty + '，' + row.borrow_date + ' ~ ' + row.return_date + '）狀態已更新為：' + payload.status + '\n備註：' + (payload.admin_note || '無')
      );
    }
    checkNegativeInventoryAlerts_();
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function adminSaveEquipment_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSpreadsheet_().getSheetByName(SHEETS.EQUIPMENT_INVENTORY);
    const rows = readSheetObjects_(SHEETS.EQUIPMENT_INVENTORY);
    const idx = rows.findIndex(function (r) { return r.equip_id === payload.equip_id; });
    if (idx !== -1) {
      sheet.getRange(rows[idx]._rowIndex, 2).setValue(payload.name);
      sheet.getRange(rows[idx]._rowIndex, 3).setValue(Number(payload.total_qty || 0));
      sheet.getRange(rows[idx]._rowIndex, 4).setValue(payload.note || '');
    } else {
      const id = payload.equip_id || nextPrefixedId_(rows, 'equip_id', 'EQ-');
      sheet.appendRow([id, payload.name, Number(payload.total_qty || 0), payload.note || '']);
    }
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 負庫存提前預警：若因逾期未歸還導致未來預約可用數量 < 0，自動寄信（＋選配 Discord）警示社務部。
 */
function checkNegativeInventoryAlerts_() {
  const inventory = readSheetObjects_(SHEETS.EQUIPMENT_INVENTORY);
  const loans = readSheetObjects_(SHEETS.EQUIPMENT_LOANS);
  const todayStr = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd');
  const alerts = [];

  inventory.forEach(function (eq) {
    const totalQty = Number(eq.total_qty || 0);
    const eqLoans = loans.filter(function (l) {
      return l.equip_id === eq.equip_id && (l.status === 'approved' || l.status === 'pending');
    });
    const overdueLoans = eqLoans.filter(function (l) {
      return l.status === 'approved' && String(l.return_date).slice(0, 10) < todayStr;
    });
    if (overdueLoans.length === 0) return;

    const overdueQty = overdueLoans.reduce(function (s, l) { return s + Number(l.qty || 0); }, 0);
    const futureLoans = eqLoans.filter(function (l) {
      return String(l.return_date).slice(0, 10) >= todayStr;
    });

    futureLoans.forEach(function (fl) {
      const bDate = String(fl.borrow_date).slice(0, 10);
      const rDate = String(fl.return_date).slice(0, 10);
      let overlappingQty = 0;
      futureLoans.forEach(function (other) {
        if (String(other.borrow_date).slice(0, 10) <= rDate && String(other.return_date).slice(0, 10) >= bDate) {
          overlappingQty += Number(other.qty || 0);
        }
      });
      const projectedAvail = totalQty - overdueQty - overlappingQty;
      if (projectedAvail < 0) {
        alerts.push(
          '器材「' + eq.name + '」預計負庫存（' + projectedAvail + '）！\n' +
          '  - 逾期未還：' + overdueLoans.map(function (o) { return o.club_name + '(' + o.qty + '個, 原定' + o.return_date + ')'; }).join('、') + '\n' +
          '  - 受影響預約：' + fl.club_name + ' (' + fl.loan_id + ', ' + bDate + '~' + rDate + ', 借 ' + fl.qty + ' 個)'
        );
      }
    });
  });

  if (alerts.length > 0) {
    notifyAdmin_('【緊急預警】社務部器材逾期導致未來預約負庫存', alerts.join('\n\n'), true);
  }
  return alerts;
}

// ==================== 模組四：社團簡介、活動與冷卻佇列部署 ====================
function getPublicClubs_() {
  return readSheetObjects_(SHEETS.CLUBS_PROFILE).map(function (c) {
    return {
      club_id: c.club_id,
      club_name: c.club_name,
      category: c.category,
      intro: c.intro,
      logo_drive_id: c.logo_drive_id,
      logo_url: c.logo_drive_id ? ('https://drive.google.com/thumbnail?id=' + c.logo_drive_id + '&sz=w400') : '',
      links: safeJsonParse_(c.links_json, {}),
      updated_at: c.updated_at
    };
  });
}

function getPublicEvents_() {
  return readSheetObjects_(SHEETS.CLUB_EVENTS).map(function (ev) {
    return {
      event_id: ev.event_id,
      club_id: ev.club_id,
      club_name: ev.club_name,
      title: ev.title,
      event_date: ev.event_date,
      location: ev.location,
      desc: ev.desc,
      image_drive_id: ev.image_drive_id,
      image_url: ev.image_drive_id ? ('https://drive.google.com/thumbnail?id=' + ev.image_drive_id + '&sz=w1200') : '',
      created_at: ev.created_at
    };
  }).reverse();
}

function getMyClubData_(club) {
  const profile = getPublicClubs_().find(function (c) { return c.club_id === club.club_id; }) || {
    club_id: club.club_id, club_name: club.club_name, category: '', intro: '', logo_drive_id: '', links: {}
  };
  const events = getPublicEvents_().filter(function (e) { return e.club_id === club.club_id; });
  return { ok: true, profile: profile, events: events };
}

function updateMyClubProfile_(payload, club) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSpreadsheet_().getSheetByName(SHEETS.CLUBS_PROFILE);
    const rows = readSheetObjects_(SHEETS.CLUBS_PROFILE);
    const idx = rows.findIndex(function (r) { return r.club_id === club.club_id; });
    const now = new Date().toISOString();

    let logoId = idx !== -1 ? rows[idx].logo_drive_id : '';
    if (payload.logo_base64) {
      logoId = saveBase64Image_(payload.logo_base64, club.club_id + '_logo');
    }

    const rowData = [
      club.club_id,
      club.club_name,
      String(payload.category || ''),
      String(payload.intro || ''),
      logoId,
      JSON.stringify(payload.links || {}),
      now
    ];
    if (idx !== -1) {
      sheet.getRange(rows[idx]._rowIndex, 1, 1, rowData.length).setValues([rowData]);
    } else {
      sheet.appendRow(rowData);
    }
    return { ok: true, logo_drive_id: logoId };
  } finally {
    lock.releaseLock();
  }
}

function saveMyClubEvent_(payload, club) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSpreadsheet_().getSheetByName(SHEETS.CLUB_EVENTS);
    const rows = readSheetObjects_(SHEETS.CLUB_EVENTS);
    const now = new Date().toISOString();
    const isEdit = !!payload.event_id;
    const idx = isEdit ? rows.findIndex(function (r) { return r.event_id === payload.event_id && r.club_id === club.club_id; }) : -1;

    let imageId = idx !== -1 ? rows[idx].image_drive_id : '';
    if (payload.image_base64) {
      imageId = saveBase64Image_(payload.image_base64, club.club_id + '_evt_' + Date.now());
    }

    const eventId = idx !== -1 ? rows[idx].event_id : ('EVT-' + Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyyMMdd-HHmmss'));
    const rowData = [
      eventId,
      club.club_id,
      club.club_name,
      String(payload.title || '').trim(),
      String(payload.event_date || '').trim(),
      String(payload.location || '').trim(),
      String(payload.desc || '').trim(),
      imageId,
      idx !== -1 ? rows[idx].created_at : now
    ];
    if (idx !== -1) {
      sheet.getRange(rows[idx]._rowIndex, 1, 1, rowData.length).setValues([rowData]);
    } else {
      sheet.appendRow(rowData);
    }
    return { ok: true, event_id: eventId };
  } finally {
    lock.releaseLock();
  }
}

function deleteMyClubEvent_(eventId, club) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSpreadsheet_().getSheetByName(SHEETS.CLUB_EVENTS);
    const rows = readSheetObjects_(SHEETS.CLUB_EVENTS);
    const idx = rows.findIndex(function (r) { return r.event_id === eventId && r.club_id === club.club_id; });
    if (idx === -1) throw new Error('找不到該活動或無權限刪除。');
    if (rows[idx].image_drive_id) {
      try { DriveApp.getFileById(rows[idx].image_drive_id).setTrashed(true); } catch (e) {}
    }
    sheet.deleteRow(rows[idx]._rowIndex);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function saveBase64Image_(dataUrl, fileNamePrefix) {
  const folderId = getProp_('DRIVE_IMAGES_FOLDER_ID');
  const match = String(dataUrl).match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,(.+)$/i);
  if (!match) throw new Error('僅支援 PNG、JPG、WEBP 或 GIF 圖片格式（禁止上傳 SVG）');
  const rawMime = match[1].toLowerCase();
  const mime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const bytes = Utilities.base64Decode(match[2]);
  if (bytes.length > 10 * 1024 * 1024) throw new Error('圖片大小不可超過 10 MB');
  const extMap = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
  const ext = extMap[mime] || 'png';
  const blob = Utilities.newBlob(bytes, mime, fileNamePrefix + '.' + ext);
  const file = DriveApp.getFolderById(folderId).createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return file.getId();
}

/**
 * 6 分鐘冷卻鎖 + PENDING_DEPLOY 佇列機制，確保絕不漏發 GitHub Actions repository_dispatch
 */
function triggerSiteDeploy_(reason) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const lastTs = Number(getProp_('LAST_DEPLOY_TS', '0'));
    const now = Date.now();
    if (now - lastTs >= DEFAULTS.DEPLOY_COOLDOWN_MS) {
      const dispatched = sendGitHubDispatch_(reason || 'manual_trigger');
      setProp_('LAST_DEPLOY_TS', String(now));
      setProp_('PENDING_DEPLOY', 'false');
      return {
        ok: true,
        queued: false,
        dispatched: dispatched,
        message: dispatched ? '已立即觸發網站重建，約 1～2 分鐘後更新上線。' : '尚未設定 GITHUB_PAT，已記錄更新狀態（請管理員於 Script Properties 填入 GITHUB_PAT）。'
      };
    } else {
      setProp_('PENDING_DEPLOY', 'true');
      const remainSec = Math.ceil((DEFAULTS.DEPLOY_COOLDOWN_MS - (now - lastTs)) / 1000);
      return {
        ok: true,
        queued: true,
        message: '目前處於網站重建冷卻期（剩餘約 ' + remainSec + ' 秒），已排入佇列，系統將於冷卻結束後自動補發重建！'
      };
    }
  } finally {
    lock.releaseLock();
  }
}

function processDeployQueue() {
  if (getProp_('PENDING_DEPLOY', 'false') !== 'true') return;
  const lastTs = Number(getProp_('LAST_DEPLOY_TS', '0'));
  if (Date.now() - lastTs >= DEFAULTS.DEPLOY_COOLDOWN_MS) {
    sendGitHubDispatch_('queued_deploy');
    setProp_('LAST_DEPLOY_TS', String(Date.now()));
    setProp_('PENDING_DEPLOY', 'false');
  }
}

function sendGitHubDispatch_(reason) {
  const pat = getProp_('GITHUB_PAT');
  if (!pat) return false;
  const owner = getProp_('GITHUB_OWNER', DEFAULTS.GITHUB_OWNER);
  const repo = getProp_('GITHUB_REPO', DEFAULTS.GITHUB_REPO);
  const url = 'https://api.github.com/repos/' + owner + '/' + repo + '/dispatches';
  recordUrlFetch_(1);
  const res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + pat,
      Accept: 'application/vnd.github+json'
    },
    payload: JSON.stringify({ event_type: 'rebuild_site', client_payload: { reason: reason } }),
    muteHttpExceptions: true
  });
  return res.getResponseCode() >= 200 && res.getResponseCode() < 300;
}

// ==================== 模組五：諮詢預約系統（行政＋創社＋共用日曆） ====================
function submitConsultation_(payload, club, type, verifiedEmail) {
  if (payload.website_hp) {
    return { ok: true, message: '預約已送出' }; // Honeypot
  }
  const email = (verifiedEmail || String(payload.email || '').trim()).toLowerCase();
  const clubOrName = type === 'admin' ? club.club_name : String(payload.club_or_name || '').trim();
  const phone = String(payload.phone || '').trim();
  const topic = String(payload.topic || '').trim();
  const slots = Array.isArray(payload.slots) ? payload.slots : [];

  if (!email || !clubOrName || !topic || slots.filter(Boolean).length === 0) {
    throw new Error('請填寫完整聯絡資訊、諮詢事由與至少 1 個志願時段。');
  }

  // 驗證諮詢時段規則：平日 (週一～週五) 10:00~22:00；假日 (週六、週日) 10:00~17:00；結束時間須晚於開始時間
  const nonEmptySlots = slots.filter(Boolean);
  for (let i = 0; i < nonEmptySlots.length; i++) {
    validateConsultationSlot_(nonEmptySlots[i]);
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSpreadsheet_().getSheetByName(SHEETS.CONSULTATIONS);
    const rows = readSheetObjects_(SHEETS.CONSULTATIONS);

    // 創社諮詢（免登入）頻率限制：全站每小時/每日上限 ＋ 同一 Email 24 小時內限送 1 次
    if (type === 'founding') {
      enforcePublicRateLimit_('public_founding_consult', 20, 50);
      const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
      const recent = rows.some(function (r) {
        return r.type === 'founding' &&
          String(r.email || '').toLowerCase() === email &&
          new Date(r.created_at).getTime() > oneDayAgo;
      });
      if (recent) {
        throw new Error('同一個 Email 24 小時內限提交一次創社諮詢預約，請稍後再試。');
      }
    }

    const maxQ = rows.reduce(function (m, r) { return Math.max(m, Number(r.queue_no || 0)); }, 0);
    const queueNo = maxQ + 1;
    const consultId = 'CON-' + Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyyMMdd-HHmmss');
    const now = new Date().toISOString();

    sheet.appendRow([
      consultId, queueNo, type, clubOrName, email, phone, topic,
      slots[0] || '', slots[1] || '', slots[2] || '', slots[3] || '', slots[4] || '',
      '', '', '待確認', '', now
    ]);

    const label = type === 'admin' ? '[行政諮詢]' : '[創社諮詢]';
    notifyAdmin_('【新諮詢預約】' + label + ' ' + clubOrName + ' (排隊序號 #' + queueNo + ')', '事由：' + topic + '\n志願時段：\n' + slots.filter(Boolean).join('\n'));
    return { ok: true, consult_id: consultId, queue_no: queueNo };
  } finally {
    lock.releaseLock();
  }
}

function listMyConsultations_(email) {
  const rows = readSheetObjects_(SHEETS.CONSULTATIONS)
    .filter(function (r) { return String(r.email || '').toLowerCase() === email.toLowerCase(); });
  return { ok: true, items: rows.reverse() };
}

function adminConfirmConsultation_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheet = getSpreadsheet_().getSheetByName(SHEETS.CONSULTATIONS);
    const rows = readSheetObjects_(SHEETS.CONSULTATIONS);
    const idx = rows.findIndex(function (r) { return r.consult_id === payload.consult_id; });
    if (idx === -1) throw new Error('找不到諮詢預約：' + payload.consult_id);
    const row = rows[idx];
    if (String(row.status || '') !== '待確認') {
      throw new Error('此諮詢預約已處理完成（狀態：' + row.status + '），請勿重複操作。');
    }

    let calEventId = '';
    const confirmedSlot = String(payload.confirmed_slot || '').trim();
    const status = payload.status || '已確認';

    // 若核准並有具體時段（例如 "2026-12-10 09:00~11:00"），自動寫入共用 Google Calendar
    if (status === '已確認' && confirmedSlot) {
      const parsed = parseSlotToDates_(confirmedSlot);
      const calId = getProp_('CALENDAR_ID');
      if (parsed && calId) {
        const cal = CalendarApp.getCalendarById(calId);
        if (cal) {
          const prefix = row.type === 'admin' ? '[行政諮詢]' : '[創社諮詢]';
          const ev = cal.createEvent(
            prefix + ' ' + row.club_or_name,
            parsed.start,
            parsed.end,
            { description: '預約編號：' + row.consult_id + '\nEmail：' + row.email + '\n電話：' + row.phone + '\n諮詢事由：' + row.topic }
          );
          calEventId = ev.getId();
        }
      }
    }

    sheet.getRange(row._rowIndex, 13).setValue(confirmedSlot);
    sheet.getRange(row._rowIndex, 14).setValue(calEventId);
    sheet.getRange(row._rowIndex, 15).setValue(status);
    if (payload.admin_note !== undefined) sheet.getRange(row._rowIndex, 16).setValue(payload.admin_note);

    enqueueOrSendEmail_(
      row.email,
      '【宜大學生會社務部】諮詢預約確認通知 (' + row.consult_id + ')',
      row.club_or_name + ' 您好：\n\n您的諮詢預約狀態已更新為：' + status +
      '\n確認諮詢時段：' + (confirmedSlot || '尚未排定') +
      '\n備註：' + (payload.admin_note || '無')
    );

    return { ok: true, calendar_event_id: calEventId };
  } finally {
    lock.releaseLock();
  }
}

function validateConsultationSlot_(slotStr) {
  const m = String(slotStr).match(/(\d{4})-(\d{2})-(\d{2}).*?(\d{2}):(\d{2})\s*[~-]\s*(\d{2}):(\d{2})/);
  if (!m) {
    throw new Error('諮詢時段格式錯誤：' + slotStr);
  }
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const startHour = Number(m[4]);
  const startMin = Number(m[5]);
  const endHour = Number(m[6]);
  const endMin = Number(m[7]);

  if (startMin !== 0 || endMin !== 0 || endHour <= startHour) {
    throw new Error('諮詢時段須為整點且結束時間必須晚於開始時間：' + slotStr);
  }

  // 以 UTC 建構日期再取 getUTCDay() 避免時區偏移
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const isWeekend = (dayOfWeek === 0 || dayOfWeek === 6);
  const maxHour = isWeekend ? 17 : 22;

  if (startHour < 10 || endHour > maxHour) {
    throw new Error(
      (isWeekend ? '假日（週六、日）' : '平日（週一～週五）') +
      '可預約時段為 10:00~' + maxHour + ':00，不符規定：' + slotStr
    );
  }
}

function parseSlotToDates_(slotStr) {
  // 支援格式："2026-12-10 09:00~11:00" 或 "2026-12-10 (星期四) 09:00~11:00"
  const m = String(slotStr).match(/(\d{4}-\d{2}-\d{2}).*?(\d{2}:\d{2})\s*[~-]\s*(\d{2}:\d{2})/);
  if (!m) return null;
  const start = new Date(m[1] + 'T' + m[2] + ':00+08:00');
  const end = new Date(m[1] + 'T' + m[3] + ':00+08:00');
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return null;
  return { start: start, end: end };
}

// ==================== 社務部管理後台總覽與管理員操作 ====================
function getPublicBookedConsultSlots_() {
  const map = {};
  const addSlot = function (date, time, label) {
    if (!date || !time) return;
    const key = date + '_' + time;
    if (!map[key]) {
      map[key] = { date: date, time: time, label: label || '已預約' };
    }
  };

  // 1. 讀取已確認預約紀錄（嚴格去識別化，僅輸出日期與時段）
  const rows = readSheetObjects_(SHEETS.CONSULTATIONS);
  rows.forEach(function (r) {
    if (String(r.status || '') !== '已確認' || !r.confirmed_slot) return;
    const m = String(r.confirmed_slot).match(/(\d{4}-\d{2}-\d{2}).*?(\d{2}:\d{2}\s*[~-]\s*\d{2}:\d{2})/);
    if (m) {
      addSlot(m[1], m[2].replace(/\s+/g, ''), '已預約');
    }
  });

  // 2. 併入共用 Google Calendar 前後 60 天內的活動（例如管理員手動排休或額外行程）
  try {
    const calId = getProp_('CALENDAR_ID');
    if (calId) {
      const cal = CalendarApp.getCalendarById(calId);
      if (cal) {
        const now = Date.now();
        const start = new Date(now - 7 * 24 * 60 * 60 * 1000);
        const end = new Date(now + 60 * 24 * 60 * 60 * 1000);
        const events = cal.getEvents(start, end);
        events.forEach(function (ev) {
          const st = ev.getStartTime();
          const et = ev.getEndTime();
          const dStr = Utilities.formatDate(st, 'Asia/Taipei', 'yyyy-MM-dd');
          const sTime = Utilities.formatDate(st, 'Asia/Taipei', 'HH:mm');
          const eTime = Utilities.formatDate(et, 'Asia/Taipei', 'HH:mm');
          addSlot(dStr, sTime + '~' + eTime, '已滿');
        });
      }
    }
  } catch (e) {}

  return Object.keys(map).map(function (k) { return map[k]; });
}

function getAdminCalendarEvents_() {
  const calId = getProp_('CALENDAR_ID');
  if (!calId) return [];
  try {
    const cal = CalendarApp.getCalendarById(calId);
    if (!cal) return [];
    const now = Date.now();
    const start = new Date(now - 30 * 24 * 60 * 60 * 1000);
    const end = new Date(now + 120 * 24 * 60 * 60 * 1000);
    return cal.getEvents(start, end).map(function (ev) {
      const st = ev.getStartTime();
      const et = ev.getEndTime();
      const dateStr = Utilities.formatDate(st, 'Asia/Taipei', 'yyyy-MM-dd');
      const startTime = Utilities.formatDate(st, 'Asia/Taipei', 'HH:mm');
      const endTime = Utilities.formatDate(et, 'Asia/Taipei', 'HH:mm');
      return {
        id: ev.getId(),
        date: dateStr,
        startTime: startTime,
        endTime: endTime,
        time: startTime + '~' + endTime,
        label: ev.getTitle() || '不開放（社務部行程）',
        editable: true
      };
    });
  } catch (e) {
    return [];
  }
}

function adminAddCalendarEvent_(payload) {
  const calId = getProp_('CALENDAR_ID');
  if (!calId) throw new Error('尚未設定共用行事曆（CALENDAR_ID）。');
  const cal = CalendarApp.getCalendarById(calId);
  if (!cal) throw new Error('找不到指定的共用 Google 日曆。');

  const dateStr = String(payload.date || '').trim();
  const startTime = String(payload.startTime || '').trim();
  const endTime = String(payload.endTime || '').trim();
  const title = String(payload.title || '不開放（社務部行程）').trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) throw new Error('日期格式錯誤，請使用 YYYY-MM-DD。');
  if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) {
    throw new Error('時間格式錯誤，請使用 HH:mm。');
  }

  const start = new Date(dateStr + 'T' + startTime + ':00+08:00');
  const end = new Date(dateStr + 'T' + endTime + ':00+08:00');
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
    throw new Error('結束時間必須晚於開始時間。');
  }

  cal.createEvent(title, start, end, {
    description: '由社務部管理後台（/admin）手動新增之行事曆時段。'
  });
  return {
    ok: true,
    calendarEvents: getAdminCalendarEvents_()
  };
}

function adminAddCalendarEventsBatch_(payload) {
  const calId = getProp_('CALENDAR_ID');
  if (!calId) throw new Error('尚未設定共用行事曆（CALENDAR_ID）。');
  const cal = CalendarApp.getCalendarById(calId);
  if (!cal) throw new Error('找不到指定的共用 Google 日曆。');

  const startDate = String(payload.startDate || '').trim();
  const endDate = String(payload.endDate || '').trim();
  const startTime = String(payload.startTime || '').trim();
  const endTime = String(payload.endTime || '').trim();
  const title = String(payload.title || '不開放（社務部行程）').trim();
  const weekdays = Array.isArray(payload.weekdays)
    ? payload.weekdays.map(function (n) { return Number(n); }).filter(function (n) { return n >= 0 && n <= 6; })
    : [];

  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    throw new Error('日期格式錯誤，請使用 YYYY-MM-DD。');
  }
  if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) {
    throw new Error('時間格式錯誤，請使用 HH:mm。');
  }
  if (endTime <= startTime) {
    throw new Error('結束時間必須晚於開始時間。');
  }

  const startMs = Date.parse(startDate + 'T00:00:00Z');
  const endMs = Date.parse(endDate + 'T00:00:00Z');
  if (isNaN(startMs) || isNaN(endMs) || endMs < startMs) {
    throw new Error('結束日期不可早於起始日期。');
  }
  if ((endMs - startMs) / 86400000 > 120) {
    throw new Error('日期區間跨度上限為 120 天。');
  }

  const targetDates = [];
  for (let ms = startMs; ms <= endMs; ms += 86400000) {
    const d = new Date(ms);
    if (weekdays.length === 0 || weekdays.indexOf(d.getUTCDay()) !== -1) {
      targetDates.push(d.toISOString().slice(0, 10));
    }
  }
  if (targetDates.length === 0) {
    throw new Error('所選日期區間與星期條件沒有符合的日期。');
  }
  if (targetDates.length > 60) {
    throw new Error('單次批次新增上限為 60 筆，請縮短日期區間或減少星期數。');
  }

  targetDates.forEach(function (dateStr) {
    const start = new Date(dateStr + 'T' + startTime + ':00+08:00');
    const end = new Date(dateStr + 'T' + endTime + ':00+08:00');
    cal.createEvent(title, start, end, {
      description: '由社務部管理後台（/admin）批次新增之行事曆時段。'
    });
  });

  return { ok: true, count: targetDates.length, calendarEvents: getAdminCalendarEvents_() };
}

function adminDeleteCalendarEvent_(payload) {
  const calId = getProp_('CALENDAR_ID');
  if (!calId) throw new Error('尚未設定共用行事曆（CALENDAR_ID）。');
  const cal = CalendarApp.getCalendarById(calId);
  if (!cal) throw new Error('找不到指定的共用 Google 日曆。');

  const eventId = String(payload.eventId || '').trim();
  if (!eventId) throw new Error('缺少日曆事件 ID。');

  const ev = cal.getEventById(eventId);
  if (!ev) throw new Error('找不到對應的日曆行程，可能已被刪除。');
  ev.deleteEvent();
  return { ok: true, calendarEvents: getAdminCalendarEvents_() };
}

function adminGetDashboard_() {
  const todayStr = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd');
  const loans = readSheetObjects_(SHEETS.EQUIPMENT_LOANS).map(function (l) {
    l.display_status = computeLoanDisplayStatus_(l, todayStr);
    return l;
  });
  return {
    ok: true,
    accountRequests: readSheetObjects_(SHEETS.ACCOUNT_REQUESTS).reverse(),
    subsidies: readSheetObjects_(SHEETS.SUBSIDY_APPS).reverse(),
    inventory: readSheetObjects_(SHEETS.EQUIPMENT_INVENTORY),
    loans: loans.reverse(),
    consultations: readSheetObjects_(SHEETS.CONSULTATIONS),
    calendarEvents: getAdminCalendarEvents_(),
    whitelist: readSheetObjects_(SHEETS.WHITELIST),
    admins: readSheetObjects_(SHEETS.ADMIN_WHITELIST),
    clubs: getPublicClubs_(),
    clubEvents: getPublicEvents_(),
    consultationNotice: getSetting_('consultation_notice', ''),
    bulletinFolderId: getProp_('DRIVE_BULLETIN_FOLDER_ID'),
    calendarId: getProp_('CALENDAR_ID'),
    pendingDeploy: getProp_('PENDING_DEPLOY', 'false') === 'true'
  };
}

function adminAddAdmin_(payload) {
  const email = String(payload.email || '').trim().toLowerCase();
  const name = String(payload.name || '').trim();
  const role = String(payload.role || 'admin').trim();
  if (!email || email.indexOf('@') === -1 || !name) {
    throw new Error('請填寫正確的管理員 Google Email 與姓名／職稱。');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSpreadsheet_().getSheetByName(SHEETS.ADMIN_WHITELIST);
    const rows = readSheetObjects_(SHEETS.ADMIN_WHITELIST);
    if (rows.some(function (r) { return String(r.email || '').trim().toLowerCase() === email; })) {
      throw new Error('此 Email 已存在於管理員名單中。');
    }
    sheet.appendRow([email, name, role]);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function adminRemoveAdmin_(payload, currentUserEmail) {
  const targetEmail = String(payload.email || '').trim().toLowerCase();
  if (!targetEmail) throw new Error('缺少管理員 Email');
  if (targetEmail === String(currentUserEmail || '').trim().toLowerCase()) {
    throw new Error('不可移除您目前登入中的管理員帳號，以免鎖死後台權限。');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSpreadsheet_().getSheetByName(SHEETS.ADMIN_WHITELIST);
    const rows = readSheetObjects_(SHEETS.ADMIN_WHITELIST);
    if (rows.length <= 1) {
      throw new Error('系統至少須保留 1 位管理員，無法全部移除。');
    }
    const target = rows.find(function (r) { return String(r.email || '').trim().toLowerCase() === targetEmail; });
    if (!target) throw new Error('找不到該管理員：' + targetEmail);
    sheet.deleteRow(target._rowIndex);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function adminUpdateClub_(payload) {
  const clubName = String(payload.club_name || '').trim();
  let clubId = String(payload.club_id || '').trim();
  if (!clubName) throw new Error('社團名稱不可為空。');

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = getSpreadsheet_();
    const now = new Date().toISOString();
    const cpSheet = ss.getSheetByName(SHEETS.CLUBS_PROFILE);
    const cpRows = readSheetObjects_(SHEETS.CLUBS_PROFILE);
    const wlSheet = ss.getSheetByName(SHEETS.WHITELIST);
    const wlRows = readSheetObjects_(SHEETS.WHITELIST);

    if (!clubId) {
      // 新增社團
      clubId = nextPrefixedId_(cpRows.concat(wlRows), 'club_id', 'CLUB-');
      cpSheet.appendRow([clubId, clubName, String(payload.category || '未分類'), String(payload.intro || ''), '', '{}', now]);
      const newEmail = String(payload.email || '').trim().toLowerCase();
      if (newEmail) {
        const wlStatus = payload.whitelist_status === 'inactive' ? 'inactive' : 'active';
        wlSheet.appendRow([clubId, clubName, newEmail, maskEmail_(newEmail), wlStatus, now]);
      }
      setProp_('PENDING_DEPLOY', 'true');
      return { ok: true, club_id: clubId };
    }

    // 編輯既有社團 Clubs_Profile
    const cpIdx = cpRows.findIndex(function (r) { return r.club_id === clubId; });
    if (cpIdx !== -1) {
      const targetRow = cpRows[cpIdx]._rowIndex;
      cpSheet.getRange(targetRow, 2).setValue(clubName);
      if (payload.category !== undefined) cpSheet.getRange(targetRow, 3).setValue(String(payload.category || ''));
      if (payload.intro !== undefined) cpSheet.getRange(targetRow, 4).setValue(String(payload.intro || ''));
      cpSheet.getRange(targetRow, 7).setValue(now);
    } else {
      cpSheet.appendRow([clubId, clubName, String(payload.category || '未分類'), String(payload.intro || ''), '', '{}', now]);
    }

    // 更新或新增 Whitelist 綁定信箱／狀態
    const newEmail = payload.email !== undefined ? String(payload.email || '').trim().toLowerCase() : '';
    let matchedWl = null;
    for (let i = wlRows.length - 1; i >= 0; i--) {
      if (wlRows[i].club_id === clubId) {
        matchedWl = wlRows[i];
        break;
      }
    }
    if (matchedWl) {
      wlSheet.getRange(matchedWl._rowIndex, 2).setValue(clubName);
      if (newEmail) {
        wlSheet.getRange(matchedWl._rowIndex, 3).setValue(newEmail);
        wlSheet.getRange(matchedWl._rowIndex, 4).setValue(maskEmail_(newEmail));
      }
      if (payload.whitelist_status !== undefined) {
        wlSheet.getRange(matchedWl._rowIndex, 5).setValue(String(payload.whitelist_status));
      }
      wlSheet.getRange(matchedWl._rowIndex, 6).setValue(now);
    } else if (newEmail) {
      const wlStatus = payload.whitelist_status === 'inactive' ? 'inactive' : 'active';
      wlSheet.appendRow([clubId, clubName, newEmail, maskEmail_(newEmail), wlStatus, now]);
    }

    setProp_('PENDING_DEPLOY', 'true');
    return { ok: true, club_id: clubId };
  } finally {
    lock.releaseLock();
  }
}

function adminUpdateClubEvent_(payload) {
  const eventId = String(payload.event_id || '').trim();
  if (!eventId) throw new Error('缺少活動編號 (event_id)');

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSpreadsheet_().getSheetByName(SHEETS.CLUB_EVENTS);
    const rows = readSheetObjects_(SHEETS.CLUB_EVENTS);
    const idx = rows.findIndex(function (r) { return r.event_id === eventId; });
    if (idx === -1) throw new Error('找不到活動：' + eventId);

    const rIdx = rows[idx]._rowIndex;
    if (payload.title !== undefined) sheet.getRange(rIdx, 4).setValue(String(payload.title).trim());
    if (payload.event_date !== undefined) sheet.getRange(rIdx, 5).setValue(String(payload.event_date).trim());
    if (payload.location !== undefined) sheet.getRange(rIdx, 6).setValue(String(payload.location).trim());
    if (payload.desc !== undefined) sheet.getRange(rIdx, 7).setValue(String(payload.desc).trim());

    setProp_('PENDING_DEPLOY', 'true');
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function adminDeleteClubEvent_(payload) {
  const eventId = String(payload.event_id || '').trim();
  if (!eventId) throw new Error('缺少活動編號 (event_id)');

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSpreadsheet_().getSheetByName(SHEETS.CLUB_EVENTS);
    const rows = readSheetObjects_(SHEETS.CLUB_EVENTS);
    const idx = rows.findIndex(function (r) { return r.event_id === eventId; });
    if (idx === -1) throw new Error('找不到活動：' + eventId);

    if (rows[idx].image_drive_id) {
      try { DriveApp.getFileById(rows[idx].image_drive_id).setTrashed(true); } catch (e) {}
    }
    sheet.deleteRow(rows[idx]._rowIndex);
    setProp_('PENDING_DEPLOY', 'true');
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function adminUpdateSettings_(payload) {
  if (payload.consultation_notice !== undefined) {
    setSetting_('consultation_notice', String(payload.consultation_notice || ''));
  }
  return { ok: true };
}

function ensureSettingsSheet_() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(SHEETS.SYSTEM_SETTINGS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEETS.SYSTEM_SETTINGS);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(['setting_key', 'setting_value', 'updated_at']);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getSetting_(key, fallback) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(SHEETS.SYSTEM_SETTINGS);
  if (!sheet || sheet.getLastRow() <= 1) return fallback !== undefined ? fallback : '';
  const rows = readSheetObjects_(SHEETS.SYSTEM_SETTINGS);
  const hit = rows.find(function (r) { return r.setting_key === key; });
  return hit ? String(hit.setting_value || '') : (fallback !== undefined ? fallback : '');
}

function setSetting_(key, value) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = ensureSettingsSheet_();
    const rows = readSheetObjects_(SHEETS.SYSTEM_SETTINGS);
    const idx = rows.findIndex(function (r) { return r.setting_key === key; });
    const now = new Date().toISOString();
    if (idx !== -1) {
      sheet.getRange(rows[idx]._rowIndex, 2).setValue(String(value));
      sheet.getRange(rows[idx]._rowIndex, 3).setValue(now);
    } else {
      sheet.appendRow([key, String(value), now]);
    }
  } finally {
    lock.releaseLock();
  }
}

// ==================== 系統用量與額度監控 ====================
function recordUrlFetch_(count) {
  try {
    const today = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd');
    const savedDate = getProp_('URLFETCH_DATE', '');
    const current = savedDate === today ? Number(getProp_('URLFETCH_COUNT', '0')) : 0;
    setProp_('URLFETCH_DATE', today);
    setProp_('URLFETCH_COUNT', String(current + (count || 1)));
  } catch (e) {}
}

function getTodayUrlFetchCount_() {
  const today = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd');
  return getProp_('URLFETCH_DATE', '') === today ? Number(getProp_('URLFETCH_COUNT', '0')) : 0;
}

function adminGetSystemUsage_() {
  // 1. Gmail 每日寄信額度
  const remainingEmail = MailApp.getRemainingDailyQuota();
  const emailLimit = Math.max(100, remainingEmail);
  const emailUsed = Math.max(0, emailLimit - remainingEmail);

  // 2. Google Drive 總容量
  let driveUsedBytes = 0;
  let driveLimitBytes = 15 * 1024 * 1024 * 1024;
  try {
    driveUsedBytes = DriveApp.getStorageUsed();
    const rawLimit = DriveApp.getStorageLimit();
    if (rawLimit > 0) driveLimitBytes = rawLimit;
  } catch (e) {}
  const driveUsedMB = Math.round((driveUsedBytes / (1024 * 1024)) * 10) / 10;
  const driveLimitGB = Math.round((driveLimitBytes / (1024 * 1024 * 1024)) * 10) / 10;
  const driveRemainingGB = Math.max(0, Math.round(((driveLimitBytes - driveUsedBytes) / (1024 * 1024 * 1024)) * 100) / 100);
  const drivePercent = driveLimitBytes > 0 ? Math.min(100, Math.round((driveUsedBytes / driveLimitBytes) * 1000) / 10) : 0;

  // 3. Google Sheets 儲存格數與各分頁筆數
  const ss = getSpreadsheet_();
  const allSheets = ss.getSheets();
  let allocatedCells = 0;
  let totalRecords = 0;
  const breakdown = allSheets.map(function (s) {
    const cells = s.getMaxRows() * s.getMaxColumns();
    const records = Math.max(0, s.getLastRow() - 1);
    allocatedCells += cells;
    totalRecords += records;
    return { name: s.getName(), records: records, cells: cells };
  });
  const cellsLimit = 10000000;

  // 4. Apps Script 觸發器、UrlFetch 計數與冷卻狀態
  const triggersCount = ScriptApp.getProjectTriggers().length;
  const lastDeployTs = Number(getProp_('LAST_DEPLOY_TS', '0'));
  const cooldownRemainSec = lastDeployTs > 0
    ? Math.max(0, Math.ceil((DEFAULTS.DEPLOY_COOLDOWN_MS - (Date.now() - lastDeployTs)) / 1000))
    : 0;

  // 5. GitHub Repo 容量與過去 1 小時建置次數
  const owner = getProp_('GITHUB_OWNER', DEFAULTS.GITHUB_OWNER);
  const repo = getProp_('GITHUB_REPO', DEFAULTS.GITHUB_REPO);
  const pat = getProp_('GITHUB_PAT');
  const ghHeaders = { Accept: 'application/vnd.github+json' };
  if (pat) ghHeaders.Authorization = 'Bearer ' + pat;

  const github = {
    ok: false,
    hasPat: Boolean(pat),
    repoSizeKB: 0,
    repoSizeMB: 0,
    repoSoftLimitMB: 1024,
    buildsLastHour: 0,
    hourlyBuildLimit: 10,
    latestRun: null,
    error: ''
  };

  try {
    recordUrlFetch_(2);
    const repoRes = UrlFetchApp.fetch('https://api.github.com/repos/' + owner + '/' + repo, {
      headers: ghHeaders,
      muteHttpExceptions: true
    });
    if (repoRes.getResponseCode() === 200) {
      const repoJson = JSON.parse(repoRes.getContentText());
      github.repoSizeKB = Number(repoJson.size || 0);
      github.repoSizeMB = Math.round((github.repoSizeKB / 1024) * 100) / 100;
      github.ok = true;
    } else {
      github.error = 'GitHub Repo API HTTP ' + repoRes.getResponseCode();
    }

    const runsRes = UrlFetchApp.fetch('https://api.github.com/repos/' + owner + '/' + repo + '/actions/runs?per_page=15', {
      headers: ghHeaders,
      muteHttpExceptions: true
    });
    if (runsRes.getResponseCode() === 200) {
      const runsJson = JSON.parse(runsRes.getContentText());
      const runs = Array.isArray(runsJson.workflow_runs) ? runsJson.workflow_runs : [];
      const oneHourAgo = Date.now() - 60 * 60 * 1000;
      github.buildsLastHour = runs.filter(function (r) {
        return new Date(r.created_at).getTime() >= oneHourAgo;
      }).length;
      if (runs.length > 0) {
        github.latestRun = {
          status: runs[0].status,
          conclusion: runs[0].conclusion,
          created_at: runs[0].created_at,
          html_url: runs[0].html_url
        };
      }
    }
  } catch (err) {
    github.error = err.message || String(err);
  }

  return {
    ok: true,
    checkedAt: new Date().toISOString(),
    email: {
      used: emailUsed,
      remaining: remainingEmail,
      limit: emailLimit
    },
    drive: {
      usedBytes: driveUsedBytes,
      limitBytes: driveLimitBytes,
      usedMB: driveUsedMB,
      limitGB: driveLimitGB,
      remainingGB: driveRemainingGB,
      percent: drivePercent
    },
    sheets: {
      allocatedCells: allocatedCells,
      cellsLimit: cellsLimit,
      totalRecords: totalRecords,
      breakdown: breakdown
    },
    appsScript: {
      triggersCount: triggersCount,
      triggersLimit: 20,
      urlFetchToday: getTodayUrlFetchCount_(),
      urlFetchLimit: 20000,
      pendingDeploy: getProp_('PENDING_DEPLOY', 'false') === 'true',
      cooldownRemainSec: cooldownRemainSec
    },
    github: github
  };
}

// ==================== 寄信封裝（預留未來 1,500 封擴充）與每日維護 ====================
function enqueueOrSendEmail_(to, subject, body) {
  const now = new Date().toISOString();
  const mailId = 'MAIL-' + Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyyMMdd-HHmmss');
  let status = 'sent';
  try {
    MailApp.sendEmail({ to: to, subject: subject, body: body });
  } catch (err) {
    status = 'failed: ' + err.message;
  }
  try {
    getSpreadsheet_().getSheetByName(SHEETS.EMAIL_QUEUE).appendRow([mailId, to, subject, body, status, now, now]);
  } catch (e) {}
}

function notifyAdmin_(subject, body, isUrgent) {
  const adminEmail = getProp_('ADMIN_NOTIFY_EMAIL');
  if (adminEmail) {
    // 寄信額度熔斷保護：非緊急通知於今日剩餘 <= 30 封時停止寄信，保留額度給正式核准／預警信
    let canSendMail = true;
    if (!isUrgent) {
      try {
        if (MailApp.getRemainingDailyQuota() <= 30) {
          canSendMail = false;
        }
      } catch (e) {}
    }
    if (canSendMail) {
      enqueueOrSendEmail_(adminEmail, subject, body);
    }
  }
  const webhook = getProp_('DISCORD_WEBHOOK_URL');
  if (webhook) {
    try {
      recordUrlFetch_(1);
      UrlFetchApp.fetch(webhook, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({ content: '**' + subject + '**\n' + body }),
        muteHttpExceptions: true
      });
    } catch (e) {}
  }
}

function enforcePublicRateLimit_(bucketKey, hourlyMax, dailyMax) {
  const now = new Date();
  const dayKey = Utilities.formatDate(now, 'Asia/Taipei', 'yyyy-MM-dd');
  const hourKey = Utilities.formatDate(now, 'Asia/Taipei', 'yyyy-MM-dd-HH');

  const savedDay = getProp_('RL_' + bucketKey + '_D_KEY', '');
  const dayCount = savedDay === dayKey ? Number(getProp_('RL_' + bucketKey + '_D_CNT', '0')) : 0;
  if (dayCount >= dailyMax) {
    throw new Error('今日公開表單送出次數已達系統上限，請明日再試或直接聯繫社務部。');
  }

  const savedHour = getProp_('RL_' + bucketKey + '_H_KEY', '');
  const hourCount = savedHour === hourKey ? Number(getProp_('RL_' + bucketKey + '_H_CNT', '0')) : 0;
  if (hourCount >= hourlyMax) {
    throw new Error('目前送出請求過於頻繁，請於下一小時再試。');
  }

  setProp_('RL_' + bucketKey + '_D_KEY', dayKey);
  setProp_('RL_' + bucketKey + '_D_CNT', String(dayCount + 1));
  setProp_('RL_' + bucketKey + '_H_KEY', hourKey);
  setProp_('RL_' + bucketKey + '_H_CNT', String(hourCount + 1));
}

/**
 * 每日排程維護（建議凌晨 3 點自動執行）：
 * 1. 刪除建立超過 180 天的補助經費 PDF
 * 2. 刪除建立超過 180 天的社團活動與對應 Drive 圖片，並標記需重建靜態站
 * 3. 檢查器材逾期負庫存預警
 */
function dailyMaintenance() {
  const cutoffMs = Date.now() - DEFAULTS.RETENTION_DAYS * 24 * 60 * 60 * 1000;

  // 1. 清理超過 180 天之補助 PDF
  const pdfFolderId = getProp_('DRIVE_PDF_FOLDER_ID');
  if (pdfFolderId) {
    const files = DriveApp.getFolderById(pdfFolderId).getFiles();
    while (files.hasNext()) {
      const f = files.next();
      if (f.getDateCreated().getTime() < cutoffMs) {
        f.setTrashed(true);
      }
    }
  }

  // 2. 清理超過 180 天之社團活動與圖片
  const evSheet = getSpreadsheet_().getSheetByName(SHEETS.CLUB_EVENTS);
  const evRows = readSheetObjects_(SHEETS.CLUB_EVENTS);
  let deletedAny = false;
  for (let i = evRows.length - 1; i >= 0; i--) {
    const createdMs = new Date(evRows[i].created_at).getTime();
    if (!isNaN(createdMs) && createdMs < cutoffMs) {
      if (evRows[i].image_drive_id) {
        try { DriveApp.getFileById(evRows[i].image_drive_id).setTrashed(true); } catch (e) {}
      }
      evSheet.deleteRow(evRows[i]._rowIndex);
      deletedAny = true;
    }
  }
  if (deletedAny) {
    setProp_('PENDING_DEPLOY', 'true');
  }

  // 3. 負庫存提前預警
  checkNegativeInventoryAlerts_();
}

function adminCleanupSheets_(payload) {
  const retentionDays = payload.retentionDays !== undefined ? Number(payload.retentionDays) : 180;
  const targets = payload.targets || {};
  const cutoffMs = retentionDays > 0 ? (Date.now() - retentionDays * 24 * 60 * 60 * 1000) : Date.now() + 86400000;

  const isBeforeCutoff = function (isoStr) {
    if (retentionDays <= 0) return true;
    const ms = new Date(isoStr).getTime();
    return !isNaN(ms) && ms < cutoffMs;
  };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = getSpreadsheet_();
    let deletedCount = 0;
    let compactedCells = 0;

    const deleteMatchedRows = function (sheetName, predicate) {
      const sheet = ss.getSheetByName(sheetName);
      if (!sheet) return;
      const rows = readSheetObjects_(sheetName);
      for (let i = rows.length - 1; i >= 0; i--) {
        if (predicate(rows[i])) {
          sheet.deleteRow(rows[i]._rowIndex);
          deletedCount++;
        }
      }
    };

    if (targets.cleanEmailQueue) {
      deleteMatchedRows(SHEETS.EMAIL_QUEUE, function (r) {
        return String(r.status || '') === 'sent' && isBeforeCutoff(r.created_at || r.sent_at);
      });
    }
    if (targets.cleanClosedLoans) {
      deleteMatchedRows(SHEETS.EQUIPMENT_LOANS, function (r) {
        const st = String(r.status || '');
        return (st === 'returned' || st === 'rejected') && isBeforeCutoff(r.updated_at || r.created_at);
      });
    }
    if (targets.cleanClosedSubsidies) {
      deleteMatchedRows(SHEETS.SUBSIDY_APPS, function (r) {
        const closed = String(r.is_closed || '') === '已結案' || String(r.apply_status || '') === '駁回';
        if (closed && isBeforeCutoff(r.updated_at || r.created_at)) {
          if (r.pdf_file_id) {
            try { DriveApp.getFileById(r.pdf_file_id).setTrashed(true); } catch (e) {}
          }
          return true;
        }
        return false;
      });
    }
    if (targets.cleanPastConsultations) {
      deleteMatchedRows(SHEETS.CONSULTATIONS, function (r) {
        return String(r.status || '') !== '待確認' && isBeforeCutoff(r.created_at);
      });
    }
    if (targets.cleanAccountHistory) {
      deleteMatchedRows(SHEETS.WHITELIST, function (r) {
        return String(r.status || '').toLowerCase() === 'inactive';
      });
      deleteMatchedRows(SHEETS.ACCOUNT_REQUESTS, function (r) {
        return String(r.status || '').toLowerCase() !== 'pending' && isBeforeCutoff(r.reviewed_at || r.created_at);
      });
    }

    if (targets.compactBlankRows !== false) {
      const allSheets = ss.getSheets();
      allSheets.forEach(function (sheet) {
        const lastRow = sheet.getLastRow();
        const lastCol = Math.max(1, sheet.getLastColumn());
        if (lastRow > 1) {
          const vals = sheet.getRange(1, 1, lastRow, lastCol).getValues();
          for (let r = vals.length - 1; r >= 1; r--) {
            const isBlank = vals[r].every(function (v) { return v === '' || v === null || v === undefined; });
            if (isBlank) {
              sheet.deleteRow(r + 1);
              compactedCells += sheet.getMaxColumns();
            }
          }
        }
        const effectiveLast = Math.max(1, sheet.getLastRow());
        const maxRows = sheet.getMaxRows();
        if (maxRows - effectiveLast > 10) {
          const toRemove = maxRows - effectiveLast - 10;
          sheet.deleteRows(effectiveLast + 11, toRemove);
          compactedCells += toRemove * sheet.getMaxColumns();
        }
      });
    }

    return {
      ok: true,
      deletedCount: deletedCount,
      compactedCells: compactedCells,
      message: '清理完成：共刪除 ' + deletedCount + ' 筆歷史資料列，並釋放 ' + compactedCells.toLocaleString() + ' 個空白儲存格！'
    };
  } finally {
    lock.releaseLock();
  }
}

// ==================== 學生會費與宜大卡查詢模組 (/membership) ====================
const MEMBERSHIP_HEADERS_ = ['student_id', 'name', 'dept', 'grade', 'fee', 'card_issued', 'updated_at'];

function ensureMembershipSheet_() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(SHEETS.MEMBERSHIP_FEES);
  if (!sheet) {
    sheet = ss.insertSheet(SHEETS.MEMBERSHIP_FEES);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(MEMBERSHIP_HEADERS_);
  }
  return sheet;
}

function normalizeStudentId_(raw) {
  return String(raw || '').trim().toUpperCase();
}

function extractStudentIdFromEmail_(email) {
  const lower = String(email || '').trim().toLowerCase();
  const domain = '@ems.niu.edu.tw';
  if (!lower.endsWith(domain)) {
    return '';
  }
  const local = lower.slice(0, -domain.length).trim();
  if (!local) return '';
  return local.charAt(0).toUpperCase() + local.slice(1);
}

/**
 * 學生端查詢本人會費與宜大卡狀態：
 * 1. 強制驗證 @ems.niu.edu.tw 網域
 * 2. 自動去掉網域並將首字母轉大寫（如 b1132025 -> B1132025）
 * 3. 嚴格僅回傳本人單筆資料，且不回傳繳費金額（fee）與其他任何學生資料
 */
function queryMyMembershipFee_(email) {
  const lowerEmail = String(email || '').trim().toLowerCase();
  const studentId = extractStudentIdFromEmail_(lowerEmail);
  if (!studentId) {
    return {
      ok: false,
      code: 'INVALID_DOMAIN',
      error: '請使用國立宜蘭大學學校信箱（@ems.niu.edu.tw）登入查詢。目前登入帳號：' + lowerEmail
    };
  }

  ensureMembershipSheet_();
  const rows = readSheetObjects_(SHEETS.MEMBERSHIP_FEES);
  const target = studentId.toUpperCase();
  const hit = rows.find(function (r) {
    return normalizeStudentId_(r.student_id) === target;
  });

  if (!hit) {
    return {
      ok: true,
      email: lowerEmail,
      student_id: studentId,
      found: false,
      record: null
    };
  }

  return {
    ok: true,
    email: lowerEmail,
    student_id: studentId,
    found: true,
    record: {
      student_id: normalizeStudentId_(hit.student_id),
      name: String(hit.name || '').trim(),
      dept: String(hit.dept || '').trim(),
      grade: String(hit.grade || '').trim(),
      card_issued: Number(hit.card_issued) === 1 || String(hit.card_issued).toLowerCase() === 'true' ? 1 : 0,
      updated_at: String(hit.updated_at || '')
    }
  };
}

function buildMembershipStats_(items) {
  let issued = 0;
  let totalFee = 0;
  items.forEach(function (m) {
    if (Number(m.card_issued) === 1) issued++;
    totalFee += Number(m.fee) || 0;
  });
  return {
    total: items.length,
    issued: issued,
    pending: items.length - issued,
    totalFee: totalFee
  };
}

function adminListMemberships_() {
  ensureMembershipSheet_();
  const rows = readSheetObjects_(SHEETS.MEMBERSHIP_FEES);
  const items = rows.map(function (r) {
    return {
      student_id: normalizeStudentId_(r.student_id),
      name: String(r.name || '').trim(),
      dept: String(r.dept || '').trim(),
      grade: String(r.grade || '').trim(),
      fee: Number(r.fee) || 0,
      card_issued: Number(r.card_issued) === 1 || String(r.card_issued).toLowerCase() === 'true' ? 1 : 0,
      updated_at: String(r.updated_at || '')
    };
  }).filter(function (m) { return !!m.student_id; });

  return {
    ok: true,
    items: items,
    stats: buildMembershipStats_(items),
    membershipTerm: getSetting_('membership_term', '115學年度')
  };
}

function adminUpdateMembershipTerm_(payload) {
  const term = String(payload.membershipTerm || '').trim().slice(0, 32);
  if (!term) throw new Error('請輸入要顯示的學年度／學期。');
  setSetting_('membership_term', term);
  return {
    ok: true,
    membershipTerm: term,
    message: '已將顯示學期更新為「' + term + '」'
  };
}

function adminUpsertMembership_(payload) {
  const studentId = normalizeStudentId_(payload.student_id);
  const name = String(payload.name || '').trim();
  if (!studentId || !name) {
    throw new Error('學號與姓名為必填欄位。');
  }
  const dept = String(payload.dept || '').trim();
  const grade = String(payload.grade || '').trim();
  const fee = Math.max(0, Number(payload.fee) || 0);
  const cardIssued = Number(payload.card_issued) === 1 || payload.card_issued === true ? 1 : 0;
  const nowIso = new Date().toISOString();

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = ensureMembershipSheet_();
    const rows = readSheetObjects_(SHEETS.MEMBERSHIP_FEES);
    const hit = rows.find(function (r) { return normalizeStudentId_(r.student_id) === studentId; });
    const rowData = [studentId, name, dept, grade, fee, cardIssued, nowIso];
    if (hit) {
      sheet.getRange(hit._rowIndex, 1, 1, MEMBERSHIP_HEADERS_.length).setValues([rowData]);
    } else {
      sheet.appendRow(rowData);
    }
    return {
      ok: true,
      updated: !!hit,
      message: (hit ? '已更新會員 ' : '已新增會員 ') + studentId + ' ' + name
    };
  } finally {
    lock.releaseLock();
  }
}

function adminToggleMembershipCard_(payload) {
  const studentId = normalizeStudentId_(payload.student_id);
  if (!studentId) throw new Error('缺少學號。');
  const nowIso = new Date().toISOString();

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = ensureMembershipSheet_();
    const rows = readSheetObjects_(SHEETS.MEMBERSHIP_FEES);
    const hit = rows.find(function (r) { return normalizeStudentId_(r.student_id) === studentId; });
    if (!hit) throw new Error('找不到該學號紀錄：' + studentId);
    const cur = Number(hit.card_issued) === 1 || String(hit.card_issued).toLowerCase() === 'true' ? 1 : 0;
    const next = payload.card_issued !== undefined
      ? (Number(payload.card_issued) === 1 || payload.card_issued === true ? 1 : 0)
      : (cur === 1 ? 0 : 1);
    sheet.getRange(hit._rowIndex, 6, 1, 2).setValues([[next, nowIso]]);
    return {
      ok: true,
      student_id: studentId,
      card_issued: next,
      updated_at: nowIso
    };
  } finally {
    lock.releaseLock();
  }
}

function adminRemoveMembership_(payload) {
  const studentId = normalizeStudentId_(payload.student_id);
  if (!studentId) throw new Error('缺少學號。');

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = ensureMembershipSheet_();
    const rows = readSheetObjects_(SHEETS.MEMBERSHIP_FEES);
    const hit = rows.find(function (r) { return normalizeStudentId_(r.student_id) === studentId; });
    if (!hit) throw new Error('找不到該學號紀錄：' + studentId);
    sheet.deleteRow(hit._rowIndex);
    return {
      ok: true,
      message: '已移除會員 ' + studentId
    };
  } finally {
    lock.releaseLock();
  }
}

function adminImportMemberships_(payload) {
  const incoming = Array.isArray(payload.rows) ? payload.rows : [];
  const mode = payload.mode === 'replace' ? 'replace' : 'merge';
  if (incoming.length === 0) throw new Error('匯入名單為空，請確認 CSV 格式。');
  if (incoming.length > 5000) throw new Error('單次匯入上限為 5,000 筆。');

  const nowIso = new Date().toISOString();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = ensureMembershipSheet_();
    const map = {};
    const order = [];

    if (mode === 'merge') {
      const existing = readSheetObjects_(SHEETS.MEMBERSHIP_FEES);
      existing.forEach(function (r) {
        const sid = normalizeStudentId_(r.student_id);
        if (!sid) return;
        map[sid] = [
          sid,
          String(r.name || '').trim(),
          String(r.dept || '').trim(),
          String(r.grade || '').trim(),
          Number(r.fee) || 0,
          Number(r.card_issued) === 1 || String(r.card_issued).toLowerCase() === 'true' ? 1 : 0,
          String(r.updated_at || nowIso)
        ];
        order.push(sid);
      });
    }

    let importedCount = 0;
    incoming.forEach(function (item) {
      const sid = normalizeStudentId_(item.student_id || item.id);
      const name = String(item.name || '').trim();
      if (!sid || !name) return;
      const row = [
        sid,
        name,
        String(item.dept || item.department || '').trim(),
        String(item.grade || '').trim(),
        Math.max(0, Number(item.fee !== undefined ? item.fee : item.feePaid) || 0),
        Number(item.card_issued !== undefined ? item.card_issued : item.cardIssued) === 1 || item.card_issued === true || item.cardIssued === true ? 1 : 0,
        nowIso
      ];
      if (!map[sid]) order.push(sid);
      map[sid] = row;
      importedCount++;
    });

    if (importedCount === 0) throw new Error('CSV 中未找到有效的學號與姓名資料。');

    const finalValues = [MEMBERSHIP_HEADERS_];
    order.forEach(function (sid) {
      if (map[sid]) finalValues.push(map[sid]);
    });

    sheet.clearContents();
    sheet.getRange(1, 1, finalValues.length, MEMBERSHIP_HEADERS_.length).setValues(finalValues);

    return {
      ok: true,
      mode: mode,
      imported: importedCount,
      total: finalValues.length - 1,
      message: (mode === 'replace' ? '已整批覆蓋匯入 ' : '已合併更新 ') + importedCount + ' 筆，目前共 ' + (finalValues.length - 1) + ' 筆。'
    };
  } finally {
    lock.releaseLock();
  }
}

// ==================== 工具函式 ====================
function readSheetObjects_(sheetName) {
  const sheet = getSpreadsheet_().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const out = [];
  for (let r = 1; r < values.length; r++) {
    const isBlankRow = values[r].every(function (v) {
      return v === '' || v === null || v === undefined;
    });
    if (isBlankRow) continue;

    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      const val = values[r][c];
      obj[headers[c]] = (val instanceof Date) ? val.toISOString() : val;
    }
    Object.defineProperty(obj, '_rowIndex', { value: r + 1, enumerable: false, writable: true });
    out.push(obj);
  }
  return out;
}

function nextPrefixedId_(rows, field, prefix) {
  let maxNum = 0;
  rows.forEach(function (r) {
    const m = String(r[field] || '').match(/(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (n > maxNum) maxNum = n;
    }
  });
  return prefix + String(maxNum + 1).padStart(3, '0');
}

function findClubEmail_(clubId) {
  const rows = readSheetObjects_(SHEETS.WHITELIST);
  const hit = rows.find(function (r) { return r.club_id === clubId && String(r.status).toLowerCase() === 'active'; });
  return hit ? hit.email : '';
}

function safeJsonParse_(str, fallback) {
  try { return JSON.parse(str); } catch (e) { return fallback; }
}
