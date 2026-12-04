import { kv } from '@vercel/kv';
import type { VercelRequest, VercelResponse } from '@vercel/node';

/**
 * تفعيل باستخدام مفتاح تفعيل.
 * المفاتيح مخزنة في KV تحت المفتاح: "activation_keys" كـ Set
 * 
 * أنت تضيف المفاتيح من GitHub (مثلاً عبر GitHub Action أو يدوياً)
 */

interface ActivatePayload {
  board_serial: string;
  activation_key: string;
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
    const body = req.body as ActivatePayload;

    if (!body?.board_serial || !body?.activation_key) {
      return res.status(400).json({ error: 'board_serial and activation_key are required' });
    }

    const activationKey = body.activation_key.trim();
    const boardSerial = body.board_serial.trim();

    // 1. تحقق أن المفتاح موجود في مصفوفة/مجموعة activation_keys
    const isValidKey = await kv.sismember('activation_keys', activationKey);

    if (!isValidKey) {
      return res.status(400).json({
        activated: false,
        error: 'مفتاح التفعيل غير صالح'
      });
    }

    // 2. تحقق أن المفتاح لم يُستخدم من قبل (اختياري لكن موصى به)
    const usedKey = await kv.get<string>(`used_key:${activationKey}`);
    if (usedKey) {
      // إذا كان مستخدماً لنفس الجهاز نسمح، وإلا نرفض
      if (usedKey !== boardSerial) {
        return res.status(400).json({
          activated: false,
          error: 'مفتاح التفعيل مستخدم مسبقاً على جهاز آخر'
        });
      }
    }

    // 3. تفعيل الجهاز
    const licenseKey = `license:${boardSerial}`;
    const now = new Date().toISOString();
    let record = await kv.get<LicenseRecord>(licenseKey);

    const newRecord: LicenseRecord = {
      activated: true,
      activation_key: activationKey,
      trial_active: false,
      trial_start: record?.trial_start || null,
      trial_end: record?.trial_end || null,
      fingerprint: body.fingerprint || record?.fingerprint,
      created_at: record?.created_at || now,
      updated_at: now
    };

    await kv.set(licenseKey, newRecord);

    // 4. سجّل أن المفتاح مستخدم وربطه بالجهاز
    await kv.set(`used_key:${activationKey}`, boardSerial);

    return res.status(200).json({
      success: true,
      activated: true,
      message: 'تم تفعيل البرنامج بنجاح'
    });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Internal error' });
  }
}
