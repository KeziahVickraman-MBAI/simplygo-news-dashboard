/**
 * Gmail -> GitHub: saves each daily "ST Transport — SimplyGo — Top 10" email
 * into reports/YYYY-MM-DD.txt in your dashboard repository. GitHub then
 * rebuilds the dashboard automatically.
 *
 * Setup (once):
 * 1. Go to https://script.google.com, create a project, paste this file in.
 * 2. Fill in CONFIG below.
 * 3. Project Settings > Script properties > add GITHUB_TOKEN with a
 *    fine-grained GitHub token limited to this one repository,
 *    permission "Contents: Read and write".
 * 4. Run syncReports once (approve the Gmail permission prompt yourself).
 * 5. Run installTrigger once to check every hour.
 */
const CONFIG = {
  owner: 'YOUR_GITHUB_USERNAME',
  repo: 'simplygo-news-dashboard',
  branch: 'main',
  // Gmail search for the report emails. Tighten with from:someone@example.com if needed.
  query: 'subject:("ST Transport" "SimplyGo" "Top 10") newer_than:7d',
  doneLabel: 'dashboard-synced',
};

function syncReports() {
  const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('Add GITHUB_TOKEN under Project Settings > Script properties.');

  const label = GmailApp.getUserLabelByName(CONFIG.doneLabel) || GmailApp.createLabel(CONFIG.doneLabel);
  const threads = GmailApp.search(`${CONFIG.query} -label:${CONFIG.doneLabel}`);

  threads.forEach((thread) => {
    const msg = thread.getMessages().pop(); // newest message in the thread
    const fromSubject = msg.getSubject().match(/(\d{4}-\d{2}-\d{2})/);
    const date = fromSubject
      ? fromSubject[1]
      : Utilities.formatDate(msg.getDate(), 'Asia/Singapore', 'yyyy-MM-dd');
    putFile(token, `reports/${date}.txt`, msg.getPlainBody(), `Add transport report ${date}`);
    thread.addLabel(label);
    console.log(`Saved reports/${date}.txt`);
  });
}

function putFile(token, path, content, message) {
  const url = `https://api.github.com/repos/${CONFIG.owner}/${CONFIG.repo}/contents/${path}`;
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' };

  // If the file already exists (a re-sent email), update it instead of failing.
  const existing = UrlFetchApp.fetch(`${url}?ref=${CONFIG.branch}`, { headers, muteHttpExceptions: true });
  const payload = {
    message,
    branch: CONFIG.branch,
    content: Utilities.base64Encode(content, Utilities.Charset.UTF_8),
  };
  if (existing.getResponseCode() === 200) payload.sha = JSON.parse(existing.getContentText()).sha;

  const res = UrlFetchApp.fetch(url, {
    method: 'put', headers, contentType: 'application/json',
    payload: JSON.stringify(payload), muteHttpExceptions: true,
  });
  if (res.getResponseCode() >= 300) {
    throw new Error(`GitHub returned ${res.getResponseCode()}: ${res.getContentText()}`);
  }
}

function installTrigger() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'syncReports')
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('syncReports').timeBased().everyHours(1).create();
}
