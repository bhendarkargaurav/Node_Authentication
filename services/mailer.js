import nodemailer from "nodemailer";
import config from "../config/authindex.js";
//import Credit from "../modals/credit.js";
//import { from } from "json2csv/JSON2CSVTransform.js";

const transporter = nodemailer.createTransport({
  host: config.smtp.host,
  port: config.smtp.port,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export const sendOTPEmail = async ({ to, otp, ttlMinutes }) => {
  const subject = "Your verification code";
  const text = `Your verification code is ${otp}. It expires in ${ttlMinutes} minutes.`;
  const html = `<p>Your verification code is <strong>${otp}</strong>.</p><p>It expires in ${ttlMinutes} minutes.</p>
                <p><strong>This is a system-generated email. Please do not reply.</strong></p>
                <p>If you did not request this OTP, contact support at <a href="mailto:contact@dgdigital.in">contact@dgdigital.in</a>.</p>`;

  const mailOptions = {
    // from: config.smtp.user,
    from: process.env.SMTP_FROM,
    to,
    replyTo: '"DG Digital Support" <contact@dgdigital.in>',
    subject,
    text,
    html,
  };

  try {
    await transporter.sendMail(mailOptions);
    return {
      sent: true,
      success: true,
      message: "Email sent successfully.",
    };
  } catch (error) {
    console.error("Error sending email:", error);
    return {
      sent: false,
      success: false,
      message: `Failed to send email: ${error.message}`,
    };
  }
};

export const sendLinkEmail = async ({ to, link, name = "User" }) => {
  if (!to || !link) {
    console.error("Missing 'to' or 'link' in sendLinkEmail");
    return {
      sent: false,
      success: false,
      message: "Receiver email or reset link missing",
    };
  }

  console.log("Sending reset email to:", to);
  console.log("Reset link:", link);

  const subject = "Password Reset Request";

  const text = `Hello ${name}, 
You requested to reset your password.
Click the link to reset your password: ${link}
This link expires in 15 minutes.`;

  const html = `
    <div style="font-family: Arial; color: #333;">
      <p>Hello ${name},</p>
      <p>You requested to reset your password.</p>
      <p>
        <a href="${link}" 
           style="padding:10px 18px;background:#4f46e5;color:white;
                  border-radius:6px;text-decoration:none;display:inline-block;"
           target="_blank">
           Reset Password
        </a>
      </p>
      <p>This link expires in 15 minutes.</p>

      <hr>
      <p style="font-size: 12px; color: #777;">
        If you did not request this, please ignore.
        <br>For support, contact 
        <a href="mailto:contact@dgdigital.in">contact@dgdigital.in</a>.
      </p>
    </div>
  `;

  const mailOptions = {
    from: process.env.SMTP_FROM,
    to,
    subject,
    text,
    html,
  };

  try {
    await transporter.sendMail(mailOptions);

    return {
      sent: true,
      success: true,
      message: "Password reset email sent successfully",
    };
  } catch (error) {
    console.error("Error sending password reset email:", error);

    return {
      sent: false,
      success: false,
      message: `Failed to send email: ${error.message}`,
    };
  }
};

export const sendPaymentSuccessEmail = async ({
  to,
  name,
  amount,
  credit,
  plan,
  paymentId,
  method,
}) => {
  const subject = "Payment Successful - Your Credits Added";

  const html = `
    <div style="background:#f4f6fb;padding:40px 0;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:10px;overflow:hidden;
              box-shadow:0 10px 25px rgba(0,0,0,0.08);">

    <!-- Header -->
    <div style="background:#2563eb;color:#ffffff;padding:22px;text-align:center;">
      <h2 style="margin:0;font-size:20px;font-weight:600;">Payment Receipt</h2>
      <p style="margin:6px 0 0;font-size:13px;opacity:0.9;">
        Thank you for your purchase
      </p>
    </div>

    <!-- Success -->
    <div style="padding:30px 30px 10px;text-align:center;">
      <div style="
        width:54px;
        height:54px;
        background:#22c55e;
        border-radius:50%;
        line-height:54px;
        font-size:28px;
        color:#ffffff;
        margin:0 auto;">
        ✓
      </div>

      <h3 style="margin:15px 0 5px;font-size:22px;font-weight:600;color:#111;">
        $${Number(amount).toFixed(2)} Paid Successfully
      </h3>

      <p style="margin:0;font-size:14px;color:#555;">
        Hi ${name || "there"}, your payment completed successfully.
      </p>
    </div>

    <div style="border-top:1.5px solid #e5e7eb;"></div>

    <!-- Details -->
    <div style="padding:25px 30px;">
      <table width="100%" style="border-collapse:collapse;font-size:14px;">

      <tr>
          <td style="padding:12px 0;color:#6b7280;">Payment ID</td>
          <td style="padding:12px 0;text-align:right;font-weight:700;color:#111;">
            ${paymentId}
          </td>
        </tr>

        <tr>
          <td style="padding:12px 0;color:#6b7280;">Plan Purchased</td>
          <td style="padding:12px 0;text-align:right;font-weight:700;color:#111;">
            ${plan}
          </td>
        </tr>

        <tr>
          <td style="padding:12px 0;color:#6b7280;">Credits Added</td>
          <td style="padding:12px 0;text-align:right;font-weight:700;color:#111;">
            ${credit}
          </td>
        </tr>

        

        <tr>
          <td style="padding:12px 0;color:#6b7280;">Payment Method</td>
          <td style="padding:12px 0;text-align:right;font-weight:700;color:#111;">
            ${method}
          </td>
        </tr>

        <tr>
          <td style="padding:12px 0;color:#6b7280;">Amount Paid</td>
          <td style="padding:12px 0;text-align:right;font-weight:700;color:#111;">
            $${Number(amount).toFixed(2)}
          </td>
        </tr>

      </table>
    </div>

    <!-- Divider -->
    <div style="border-top:1.5px solid #e5e7eb;"></div>

    <!-- Footer -->
    <div style="padding:18px 25px;text-align:center;font-size:12px;color:#6b7280;background:#f9fafb;">
      This is an automated email. Please do not reply.<br/>
      If you need assistance, contact us at
      <a href="mailto:purchase4devoutgrowth@gmail.com" style="color:#2563eb;text-decoration:none;">
        purchase4devoutgrowth@gmail.com
      </a>
    </div>

  </div>
</div>


  `;

  const mailOptions = {
    from: process.env.SMTP_FROM,
    to,
    subject,
    html,
  };

  try {
    const info = await transporter.sendMail(mailOptions);

    return {
      sent: true,
      success: true,
      message: "Payment success email sent",
      info,
    };
  } catch (error) {
    console.error("Error sending payment success email:", error);
    return {
      sent: false,
      success: false,
      message: `Failed: ${error.message}`,
    };
  }
};

// export const sendPaymentSuccessEmail = async ({ to, name, amount, credit }) => {
//   const subject = "Payment Successfull - Credits Added";
//   const html = `
//     <div style="font-family: Arial, sans-serif; color: #333;">
//     <h2>Hii ${name || ""},</h2>
//     <p>We’ve received your payment of <strong>₹${amount}</strong>.</p>
//       <p><strong>${credit}</strong> credits have been successfully added to your account.</p>
//       <p>Thank you for your purchase and for using our platform </p>
//       <hr>
//       <p style="font-size: 12px; color: #777;">
//         This is an automated email. Please do not reply.<br>
//         If you need help, contact us at
//         <a href="mailto:contact@dgdigital.in">contact@dgdigital.in</a>.
//       </p>
//     </div>
//     `;

//     const mailOptions = {
//       from: process.env.SMTP_FROM,
//       to,
//       subject,
//       html
//     };
//     try {

//     } catch (error) {
//       console.error("Error sending payment success email;", error);
//       return {
//         send: false,
//         success: false,
//         message: `Failed: ${error.message}` };
//     }
// };
