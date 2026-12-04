import { kv } from '@vercel/kv';
import type { VercelRequest, VercelResponse } from '@vercel/node';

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

const TRIAL_DAYS = 7;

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

    if (record?.activated) {
      return res.status(200).json({
        activated: true,
        trial_active: false,
        trial_start: record.trial_start,
        trial_end: record.trial_end,
        message: 'الجهاز مفعل بالفعل'
      });
    }

    if (record?.trial_active && record.trial_end) {
      const end = new Date(record.trial_end);
      if (new Date() < end) {
        return res.status(200).json({
          activated: false,
          trial_active: true,
          trial_start: record.trial_start,
          trial_end: record.trial_end,
          message: 'التجربة المجانية جارية بالفعل'
        });
      }
    }

    const now = new Date();
    const end = new Date(now);
    end.setDate(end.getDate() + TRIAL_DAYS);

    const newRecord: LicenseRecord = {
      activated: false,
      trial_active: true,
      trial_start: now.toISOString(),
      trial_end: end.toISOString(),
      fingerprint: body.fingerprint,
      created_at: record?.created_at || now.toISOString(),
      updated_at: now.toISOString()
    };

    await kv.set(key, newRecord);

    return res.status(200).json({
      activated: false,
      trial_active: true,
      trial_start: newRecord.trial_start,
      trial_end: newRecord.trial_end,
      message: `تم بدء التجربة المجانية لمدة ${TRIAL_DAYS} أيام`
    });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Internal error' });
  }
}
