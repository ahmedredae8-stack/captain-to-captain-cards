import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isPublishedArtworkAccessAllowed, isSafeArtworkPath } from "@/lib/artwork-access";

/** مدة صلاحية رابط الصورة: 6 ساعات (المتصفح يحتفظ بالصورة في الكاش طوال هذه المدة). */
const SIGN_SECONDS = 6 * 3600;

function validateArtworkPath(input: unknown): { path: string } {
  if (typeof input !== "object" || input === null || !("path" in input)) {
    throw new Error("Invalid artwork request");
  }

  const path = input.path;
  if (typeof path !== "string" || !isSafeArtworkPath(path)) {
    throw new Error("Invalid artwork request");
  }

  return { path };
}

function validateArtworkPaths(input: unknown): { paths: string[] } {
  if (typeof input !== "object" || input === null || !("paths" in input)) {
    throw new Error("Invalid artwork request");
  }
  const raw = (input as { paths: unknown }).paths;
  if (!Array.isArray(raw)) throw new Error("Invalid artwork request");
  const paths = [...new Set(raw.filter((p): p is string => typeof p === "string" && isSafeArtworkPath(p)))].slice(0, 400);
  return { paths };
}

/** رابط صورة واحدة (باقٍ للتوافق مع الاستوديو). */
export const getPublishedArtworkUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(validateArtworkPath)
  .handler(async ({ data, context }) => {
    const { data: artwork, error: lookupError } = await context.supabase
      .from("artwork_poses")
      .select("image_path,created_by")
      .eq("image_path", data.path)
      .limit(1)
      .maybeSingle();

    if (
      lookupError ||
      !artwork ||
      !isPublishedArtworkAccessAllowed(data.path, artwork.image_path, artwork.created_by)
    ) {
      throw new Error("Artwork unavailable");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error: signingError } = await supabaseAdmin.storage
      .from("game-artwork")
      .createSignedUrl(data.path, SIGN_SECONDS);

    if (signingError || !signed?.signedUrl) {
      throw new Error("Artwork unavailable");
    }

    return signed.signedUrl;
  });

/**
 * كل روابط الصور في طلب واحد.
 * قبل هذا كانت كل بطاقة سفينة تطلب كل صورة بطلب منفصل وتحصل على رابط جديد كل مرة،
 * فيعيد المتصفح تنزيل نفس الصورة مرات كثيرة — وهذا سبب الصور التي لا تظهر بعد المقدمة.
 */
export const getPublishedArtworkUrls = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(validateArtworkPaths)
  .handler(async ({ data, context }) => {
    const out: Record<string, string> = {};
    if (!data.paths.length) return out;

    const { data: rows, error: lookupError } = await context.supabase
      .from("artwork_poses")
      .select("image_path,created_by")
      .in("image_path", data.paths);
    if (lookupError || !rows) return out;

    const allowed = rows
      .filter((r) => isPublishedArtworkAccessAllowed(r.image_path, r.image_path, r.created_by))
      .map((r) => r.image_path);
    if (!allowed.length) return out;

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error } = await supabaseAdmin.storage
      .from("game-artwork")
      .createSignedUrls([...new Set(allowed)], SIGN_SECONDS);
    if (error || !signed) return out;

    for (const s of signed) {
      if (s.path && s.signedUrl && !s.error) out[s.path] = s.signedUrl;
    }
    return out;
  });
