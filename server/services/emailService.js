
const { Resend } = require('resend')

const resend = new Resend(process.env.RESEND_API_KEY)

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[char])
}

async function sendVerificationOtp(email, otp, fullName) {
    if (!process.env.RESEND_API_KEY) {
        throw new Error('Resend API key is not configured.')
    }

    const safeName = escapeHtml(fullName)

    const { data, error } = await resend.emails.send({
        from: 'RainMap Chennai <onboarding@resend.dev>',
        to: [email],
        subject: 'Your RainMap Verification Code',
        text: `Hello ${fullName},

Your RainMap email verification code is ${otp}.

This code expires in 10 minutes.

If you did not request this, please ignore this email.

RainMap Chennai Team`,
        html: `
            <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px;background:#f8f5ff;border-radius:16px;">
                <h2 style="color:#8050c8;">🌧️ RainMap Chennai</h2>
                <p>Hello ${safeName},</p>
                <p>Use this code to verify your email address:</p>
                <div style="background:white;padding:20px;text-align:center;border-radius:12px;">
                    <h1 style="letter-spacing:8px;color:#8050c8;">${otp}</h1>
                </div>
                <p>This code expires in <strong>10 minutes</strong>.</p>
                <p style="color:#777;font-size:13px;">If you did not request this, please ignore this email.</p>
                <p>RainMap Chennai Team 💜</p>
            </div>
        `
    })

    if (error) {
        console.error('Resend email error:', error)
        throw new Error('Unable to send verification email.')
    }

    return data
}

module.exports = { sendVerificationOtp }
