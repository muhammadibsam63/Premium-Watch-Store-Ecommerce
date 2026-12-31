import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { User } from '@/lib/models';
import { requireUser, publicUser, apiError } from '@/lib/auth';

// Partial profile update for the signed-in customer. Only fields actually
// sent are changed. avatarUrl accepts an https image URL or '' to clear;
// direct upload needs Cloudinary, which the profile page reports honestly.
//
// firstName / lastName / displayName / dateOfBirth: lib/models.js (not owned
// by this workstream) has no such fields yet, so they are stored as additive
// fields via the raw collection and read back with lean(). `name` (the field
// the rest of the store displays) is kept in sync: displayName wins, else
// "firstName lastName". Add these four fields to userSchema and this code
// keeps working unchanged.
const clean = (v, max) => String(v ?? '').trim().slice(0, max);

export async function PATCH(req) {
  try {
    const me = await requireUser();
    const body = await req.json().catch(() => ({}));
    const update = {};   // schema fields (mongoose)
    const extra = {};    // additive fields (raw collection)
    const unsetExtra = {};

    const hasNameParts = ['firstName', 'lastName', 'displayName'].some((k) => typeof body[k] === 'string');
    if (hasNameParts) {
      const firstName = clean(body.firstName, 40);
      const lastName = clean(body.lastName, 40);
      const displayName = clean(body.displayName, 80);
      if (firstName.length < 1) return Response.json({ error: 'Enter your first name.', field: 'firstName' }, { status: 400 });
      const name = displayName || [firstName, lastName].filter(Boolean).join(' ');
      if (name.length < 2) return Response.json({ error: 'Enter your name.', field: 'displayName' }, { status: 400 });
      extra.firstName = firstName;
      extra.lastName = lastName;
      extra.displayName = displayName;
      update.name = name;
    } else if (typeof body.name === 'string') {
      const name = clean(body.name, 80);
      if (name.length < 2) return Response.json({ error: 'Enter your full name.' }, { status: 400 });
      update.name = name;
    }

    if (typeof body.dateOfBirth === 'string') {
      const dob = body.dateOfBirth.trim();
      if (!dob) {
        unsetExtra.dateOfBirth = '';
      } else {
        const d = new Date(`${dob}T00:00:00Z`);
        const now = new Date();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || Number.isNaN(d.getTime())
          || d.getTime() > now.getTime() || d.getUTCFullYear() < now.getUTCFullYear() - 120) {
          return Response.json({ error: 'Enter a valid date of birth.', field: 'dateOfBirth' }, { status: 400 });
        }
        extra.dateOfBirth = d;
      }
    }

    if (typeof body.gender === 'string') {
      const gender = body.gender.trim();
      if (!['', 'female', 'male', 'other', 'prefer_not_to_say'].includes(gender)) {
        return Response.json({ error: 'Select a valid gender option.', field: 'gender' }, { status: 400 });
      }
      update.gender = gender;
    }
    if (typeof body.phone === 'string') {
      const phone = clean(body.phone, 30);
      if (phone && !/^\+?[\d\s()-]{7,20}$/.test(phone)) {
        return Response.json({ error: 'Enter a valid phone number.', field: 'phone' }, { status: 400 });
      }
      update.phone = phone;
    }
    if (typeof body.marketingConsent === 'boolean') {
      update.marketingConsent = body.marketingConsent;
      update['preferences.notifications.marketingEmails'] = body.marketingConsent;
    }
    if (typeof body.avatarUrl === 'string') {
      const url = clean(body.avatarUrl, 600);
      if (url && !/^https:\/\/[^\s]+$/i.test(url)) {
        return Response.json({ error: 'Profile picture must be an https image URL.' }, { status: 400 });
      }
      update.avatarUrl = url;
    }
    if (!Object.keys(update).length && !Object.keys(extra).length && !Object.keys(unsetExtra).length) {
      return Response.json({ error: 'Nothing to update.' }, { status: 400 });
    }
    await connectDB();
    let u = null;
    if (Object.keys(update).length) {
      u = await User.findByIdAndUpdate(me._id, update, { new: true }).lean();
    }
    if (Object.keys(extra).length || Object.keys(unsetExtra).length) {
      await User.collection.updateOne(
        { _id: new mongoose.Types.ObjectId(String(me._id)) },
        {
          ...(Object.keys(extra).length ? { $set: { ...extra, updatedAt: new Date() } } : {}),
          ...(Object.keys(unsetExtra).length ? { $unset: unsetExtra } : {}),
        },
      );
      u = await User.findById(me._id).lean();
    }
    if (!u) u = await User.findById(me._id).lean();
    return Response.json({
      user: {
        ...publicUser(u), avatarUrl: u.avatarUrl || '',
        firstName: u.firstName || '', lastName: u.lastName || '',
        displayName: u.displayName || '', gender: u.gender || '',
        dateOfBirth: u.dateOfBirth ? new Date(u.dateOfBirth).toISOString().slice(0, 10) : '',
      },
    });
  } catch (e) { return apiError(e); }
}
