/**
 * HEM Drive Upload — Google Apps Script web app.
 *
 * Runs under Steven's own Google account. The GitHub pipeline POSTs each
 * finished video here and this script saves it into the
 * "HEM TikTok Videos" Drive folder, plus a caption .txt next to it.
 *
 * Security: every request must carry the upload key. The key is NOT stored
 * in this code (the GitHub repo is public). It lives in a file named
 * "upload-key.txt" inside the same Drive folder, so Steven can always find it,
 * and in the GitHub secret DRIVE_UPLOAD_KEY.
 *
 * Deploy: Deploy > New deployment > Web app,
 *   Execute as: Me    Who has access: Anyone
 * Copy the /exec URL into the GitHub secret DRIVE_UPLOAD_URL.
 */

const FOLDER_ID = '148CHBE9TBorjO_Pd4VaLnP6Z0ynsuwxt'; // "HEM TikTok Videos"
const KEY_FILE_NAME = 'upload-key.txt';

function respond_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function uploadKey_(folder) {
  const cache = CacheService.getScriptCache();
  const cached = cache.get('upload_key');
  if (cached) return cached;
  const files = folder.getFilesByName(KEY_FILE_NAME);
  if (!files.hasNext()) throw new Error('upload-key.txt is missing from the folder');
  const key = files.next().getBlob().getDataAsString().trim();
  if (key.length < 20) throw new Error('upload-key.txt looks empty or too short');
  cache.put('upload_key', key, 21600); // 6 hours
  return key;
}

function safeName_(name) {
  return String(name || 'HEM video')
    .replace(/[\\/:*?"<>|\r\n]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 150);
}

/** Health check: open the /exec URL in a browser to see this. */
function doGet() {
  return respond_({ ok: true, service: 'HEM Drive Upload' });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return respond_({ ok: false, error: 'empty request' });
    }
    const body = JSON.parse(e.postData.contents);
    const folder = DriveApp.getFolderById(FOLDER_ID);

    if (!body.key || body.key !== uploadKey_(folder)) {
      return respond_({ ok: false, error: 'bad upload key' });
    }
    if (!body.video_b64) {
      return respond_({ ok: false, error: 'no video in request' });
    }

    const name = safeName_(body.name);
    const bytes = Utilities.base64Decode(body.video_b64);
    const video = folder.createFile(Utilities.newBlob(bytes, 'video/mp4', name + '.mp4'));

    let captionId = null;
    if (body.caption_text) {
      const txt = folder.createFile(name + ' - caption.txt', String(body.caption_text), MimeType.PLAIN_TEXT);
      captionId = txt.getId();
    }

    return respond_({
      ok: true,
      id: video.getId(),
      url: video.getUrl(),
      size: video.getSize(),
      caption_id: captionId,
    });
  } catch (err) {
    return respond_({ ok: false, error: String(err) });
  }
}
