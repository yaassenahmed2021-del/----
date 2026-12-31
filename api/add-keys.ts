import { kv } from '@vercel/kv';
import type { VercelRequest, VercelResponse } from '@vercel/node';

/**
 * إضافة مفاتيح تفعيل إلى المجموعة "activation_keys"
 * محمي بـ ADMIN_SECRET
 * 
 * يمكنك استدعاؤه من GitHub Actions بهذا الشكل:
 * curl -X POST https://your-api.vercel.app/api/add-keys \
 *   -H "Content-Type: application/json" \
 *   -d '{"secret":"YOUR_SECRET","keys":["KEY1","KEY2","KEY3"]}'
 */

// بدون قيمة افتراضية: إن لم يُضبط المتغير في Vercel تُرفض كل الطلبات
const ADMIN_SECRET = process.env.ADMIN_SECRET;

interface AddKeysPayload {
  secret: string;
  keys: string[];
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const body = req.body as AddKeysPayload;

    if (!ADMIN_SECRET || body?.secret !== ADMIN_SECRET) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    if (!Array.isArray(body.keys) || body.keys.length === 0) {
      return res.status(400).json({ error: 'keys must be a non-empty array' });
    }

    // أضف المفاتيح إلى Set اسمه activation_keys
    const cleanKeys = body.keys.map(k => String(k).trim()).filter(Boolean);
    if (cleanKeys.length === 0) {
      return res.status(400).json({ error: 'no valid keys' });
    }

    await kv.sadd('activation_keys', ...cleanKeys);

    return res.status(200).json({
      success: true,
      added: cleanKeys.length,
      message: `تم إضافة ${cleanKeys.length} مفتاح/مفاتيح`
    });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Internal error' });
  }
}
