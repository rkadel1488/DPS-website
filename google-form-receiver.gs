/**
 * Receives the website's forms: one row per submission in this Sheet, plus an email.
 *
 * Setup, signed in to the school's Google account:
 * 1. Create a Google Sheet, then Extensions > Apps Script. Paste this whole file in and save.
 * 2. Choose "testSubmission" in the toolbar, press Run and approve access.
 *    A test row and a test email should arrive.
 * 3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 * 4. Copy the web app URL (ends in /exec) into FORM_ENDPOINT in assets/js/main.js.
 */
const NOTIFY_EMAIL = 'tn.dps2026@gmail.com';

// Column names match the "name" attributes of the website's form fields.
const FORMS = {
  Admissions: ['Student name', 'Date of birth', 'Grade', 'Curriculum', 'Parent or guardian', 'Mother', 'Phone', 'Email', 'Address', 'Facilities', 'Readiness', 'Notes'],
  Contact: ['Name', 'Phone', 'Email', 'Topic', 'Message'],
  Feedback: ['Name', 'Address', 'First visit', 'Found what they needed', 'What was missing', 'Ease of use', 'Message', 'Suggestions'],
  Newsletter: ['Email'],
};

function doPost(e) {
  const form = e.parameter.form;
  const columns = Object.keys(FORMS).includes(form) ? FORMS[form] : null;
  const values = (columns || []).map(c => String(e.parameter[c] || '').trim().slice(0, 5000));
  if (!values.some(Boolean)) return reply({ ok: false });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = book.getSheetByName(form);
    if (!sheet) {
      sheet = book.insertSheet(form);
      sheet.appendRow(['Received', ...columns]);
    }
    // The leading ' stores text as typed, so a visitor cannot inject a formula.
    sheet.appendRow([new Date(), ...values.map(v => v && "'" + v)]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  // The row is already saved, so a failed email must not tell the visitor to resend.
  try {
    const email = values[columns.indexOf('Email')] || '';
    MailApp.sendEmail({
      to: NOTIFY_EMAIL,
      subject: 'Website form: ' + form,
      body: columns.map((c, i) => c + ': ' + (values[i] || '-')).join('\n'),
      ...(/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email) && { replyTo: email }),
    });
  } catch (err) {
    console.error(err);
  }
  return reply({ ok: true });
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function testSubmission() {
  const result = doPost({ parameter: { form: 'Contact', Name: 'Test', Message: '=1+1 should stay as text' } });
  if (!JSON.parse(result.getContent()).ok) throw new Error('Test submission failed');
}
