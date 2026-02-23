import { NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';

// Initialize Upstash Redis
const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

export async function POST(req) {
  try {
    const formData = await req.formData();
    const file = formData.get('pdf');
    const email = formData.get('email');
    const name = formData.get('name');
    const messageKey = formData.get('messageKey') || 'message1';

    if (!file || !email) {
      return NextResponse.json({ error: 'Missing file or email' }, { status: 400 });
    }

    // Convert Blob to Buffer
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes).toString('base64');

    // Create job ID
    const jobId = `cert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    // Store in Redis with job details
    const jobData = {
      jobId,
      buffer,
      email,
      name,
      messageKey,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    // Store in Redis (expire after 24 hours)
    await redis.setex(jobId, 86400, JSON.stringify(jobData));

    // Also add to a pending queue list
    await redis.lpush('pending_certificates', jobId);

    return NextResponse.json({ 
      success: true, 
      jobId,
      message: 'Certificate queued for sending!' 
    });

  } catch (error) {
    console.error('API Error:', error);
    return NextResponse.json({ error: error.message || 'Server error' }, { status: 500 });
  }
}