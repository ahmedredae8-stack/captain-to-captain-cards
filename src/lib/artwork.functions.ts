import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isPublishedArtworkAccessAllowed, isSafeArtworkPath } from "@/lib/artwork-access";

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

export const getPublishedArtworkUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validateArtworkPath)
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
      .createSignedUrl(data.path, 3600);

    if (signingError || !signed?.signedUrl) {
      throw new Error("Artwork unavailable");
    }

    return signed.signedUrl;
  });