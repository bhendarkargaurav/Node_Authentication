import { google } from "googleapis";
import fs from "fs";
import path from "path";

const CLIENT_ID = process.env.CLIENT_ID;
const CLIENT_SECRET = process.env.CLIENT_SECRET;
const REDIRECT_URI = process.env.REDIRECT_URI;
const DRIVE_FOLDER_ID = process.env.DRIVE_FOLDER_ID;

const TOKEN_PATH = path.join(process.cwd(), "creds.json"); //current working directory
const TEMP_DIR = path.join(process.cwd(), "exports");

export const uploadCsvToDrive = async (_, res) => {
  // Creates a Google OAuth2 client with your credentials
  const oauth2Client = new google.auth.OAuth2(
    CLIENT_ID,
    CLIENT_SECRET,
    REDIRECT_URI,
  );

  if (fs.existsSync(TOKEN_PATH)) {
    const tokens = JSON.parse(fs.readFileSync(TOKEN_PATH, "utf-8"));
    oauth2Client.setCredentials(tokens);
  } else {
    // generate token for fist time
    const authUrl = oauth2Client.generateAuthUrl({
      access_type: "offline", //  to get refresh token
      scope: [
        "https://www.googleapis.com/auth/drive.file",
        "https://www.googleapis.com/auth/userinfo.profile",
      ],
    });
    console.log("Open this URL in browser and paste code here:", authUrl);
    return;
  }

  // if refresh token expired
  oauth2Client.on("tokens", (tokens) => {
    if (tokens.refresh_token) {
      fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens, null, 2));
    }
  });

  const drive = google.drive({ version: "v3", auth: oauth2Client });

  // fetch latest CSV from export folder
  const files = fs.readdirSync(TEMP_DIR).filter((f) => f.endsWith(".csv"));
  if (!files.length) throw new Error("No CSV files found");

  const latest = files
    .map((f) => ({
      name: f,
      path: path.join(TEMP_DIR, f),
      time: fs.statSync(path.join(TEMP_DIR, f)).mtimeMs,
    }))
    .sort((a, b) => b.time - a.time)[0];

  //Upload to Drive
  const uploaded = await drive.files.create({
    requestBody: { name: latest.name, parents: [DRIVE_FOLDER_ID] },
    media: { mimeType: "text/csv", body: fs.createReadStream(latest.path) },
    fields: "id",
  });

  try {
    await drive.permissions.create({
      fileId: uploaded.data.id,
      requestBody: { role: "reader", type: "anyone" },
    });
  } catch (err) {
    console.error("Permission error:", err);
  }

  // Get shareable link
  const file = await drive.files.get({
    fileId: uploaded.data.id,
    fields: "webViewLink, webContentLink",
  });
  console.log("File metadata:", file.data);
  console.log("File metadata:", file);

  fs.unlinkSync(latest.path);

  try {
    res.status(200).json({
      success: true,
      link: file.data.webViewLink,
      download: file.data.webContentLink,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};
