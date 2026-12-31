import { kv } from '@vercel/kv';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const TRIAL_DAYS = 2; // يجب أن تطابق القيمة في start-trial.ts

interface DevicePayload {
  board_serial: string;
  fingerprint?: string;
}

interface LicenseRecord {
  activated: boolean;
  activation_key?: string;
  trial_active: boolean;
  trial_start: string | null;
  trial_end: string | null;
  fingerprint?: string;
  created_at: string;
  updated_at: string;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const body = req.body as DevicePayload;
    if (!body?.board_serial) {
      return res.status(400).json({ error: 'board_serial is required' });
    }

    const key = `license:${body.board_serial}`;
    let record = await kv.get<LicenseRecord>(key);

    if (!record) {
      return res.status(200).json({
        activated: false,
        trial_active: false,
        trial_start: null,
        trial_end: null,
        message: 'الجهاز غير مسجل. يمكنك بدء التجربة المجانية أو إدخال مفتاح تفعيل.'
      });
    }

    // تحقق من انتهاء التجربة
    let trial_active = record.trial_active;
    if (trial_active && record.trial_start && record.trial_end) {
      // تقصير التجارب القديمة التي بدأت بمدة أطول
      const limit = new Date(record.trial_start);
      limit.setDate(limit.getDate() + TRIAL_DAYS);
      if (new Date(record.trial_end) > limit) {
        record.trial_end = limit.toISOString();
        await kv.set(key, record);
      }

      if (new Date() > new Date(record.trial_end)) {
        trial_active = false;
        record.trial_active = false;
        record.updated_at = new Date().toISOString();
        await kv.set(key, record);
      }
    }

    return res.status(200).json({
      activated: record.activated,
      trial_active,
      trial_start: record.trial_start,
      trial_end: record.trial_end,
      message: record.activated
        ? 'مفعل'
        : trial_active
        ? 'التجربة نشطة'
        : 'غير مفعل'
    });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Internal error' });
  }
}
