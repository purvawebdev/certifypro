import { NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';
import nodemailer from 'nodemailer';

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD,
  },
});

// Predefined email messages
const messages = {
  message1: {
    subject: 'Certificate of Appreciation - Gryphon Academy Training',
    html: (name) => `
      <div style="font-family: sans-serif; padding: 0; margin: 0; max-width: 600px;">
        <p>Dear <strong>${name}</strong>,</p>
        
        <p>We are thrilled to present you with your <strong>digital certificate</strong> in recognition of your successful completion of the training program at <strong>Gryphon Academy</strong>. This certificate is a testament to your skills and expertise, which you have diligently cultivated during your time with us.</p>
        
        <p>We believe that this accomplishment will serve as a stepping stone toward a brighter and more promising future in your chosen field. The skills you've gained will not only open doors to new opportunities but also empower you to stand out in a competitive job market.</p>
        
        <p>Wishing you all the best in your future endeavors!</p>
        
        <p style="margin-top: 30px;">
          Warm regards,<br>
          <strong>Gryphon Academy Team</strong>
        </p>
        
        <hr style="margin-top: 30px; border: none; border-top: 1px solid #eee;">
        <p style="font-size: 12px; color: #666;">Please find your certificate attached to this email.</p>
      </div>
    `
  },
  message2: {
    subject: 'Congratulations on Your Achievement! - Gryphon Academy',
    html: (name) => `
      <div style="font-family: sans-serif; padding: 0; margin: 0; max-width: 600px;">
        <p>Hi <strong>${name}</strong>,</p>
        
        <p>🎉 Congratulations! You've successfully completed your training at Gryphon Academy!</p>
        
        <p>Your dedication and hard work have paid off. We're proud to recognize your achievement with this certificate of completion.</p>
        
        <p>This is just the beginning of your journey. Use the skills you've learned to make an impact in your career.</p>
        
        <p style="margin-top: 30px;">
          Best wishes,<br>
          <strong>Gryphon Academy Team</strong>
        </p>
        
        <hr style="margin-top: 30px; border: none; border-top: 1px solid #eee;">
        <p style="font-size: 12px; color: #666;">Your certificate is attached. Download and share your achievement!</p>
      </div>
    `
  }
};

export async function GET(req) {
  // Verify cron secret
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    let processed = 0;
    let failed = 0;

    // Get pending job IDs
    const pendingJobs = await redis.lrange('pending_certificates', 0, -1);

    for (const jobId of pendingJobs) {
      try {
        const jobDataStr = await redis.get(jobId);
        if (!jobDataStr) continue;

        let jobData;
        if (typeof jobDataStr === 'string') {
          jobData = JSON.parse(jobDataStr);
        } else if (typeof jobDataStr === 'object') {
          jobData = jobDataStr;
        } else {
          console.warn(`Unexpected data type for ${jobId}`);
          continue;
        }

        if (jobData.status === 'pending') {
          const buffer = Buffer.from(jobData.buffer, 'base64');
          const messageKey = jobData.messageKey || 'message1';
          const messageTemplate = messages[messageKey] || messages['message1'];

          // Send email
          await transporter.sendMail({
            from: `"Gryphon Academy" <${process.env.GMAIL_USER}>`,
            to: jobData.email,
            subject: messageTemplate.subject,
            html: messageTemplate.html(jobData.name),
            attachments: [
              {
                filename: `${jobData.name}_Certificate.pdf`,
                content: buffer,
                contentType: 'application/pdf',
              },
            ],
          });

          // Remove from pending queue
          await redis.lrem('pending_certificates', 1, jobId);

          // Mark as sent
          jobData.status = 'sent';
          await redis.setex(jobId, 86400, JSON.stringify(jobData));

          processed++;
        }
      } catch (err) {
        console.error(`Failed to send job ${jobId}:`, err);
        failed++;
      }
    }

    return NextResponse.json({ 
      success: true, 
      processed, 
      failed,
      message: `Processed ${processed} certificates, ${failed} failed`
    });
  } catch (error) {
    console.error('Cron Error:', error);
    return NextResponse.json({ error: error.message || 'Server error' }, { status: 500 });
  }
}