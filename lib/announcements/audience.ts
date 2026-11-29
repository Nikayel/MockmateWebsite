/**
 * Who an announcement is shown to.
 *
 * Signed-out visitors see an announcement only when it opts in with
 * `showToGuests` and targets "all". Most announcements are product updates
 * ("we fixed a bug in debugging sessions"); shown to someone who has never
 * used the product, they read as a warning that it is broken.
 */

export interface AnnouncementAudienceFields {
  targetAudience?: string
  targetUserIds?: string[] | null
  showToGuests?: boolean
}

export interface AnnouncementViewer {
  userId: string | null
  tier: string
}

export function isAnnouncementForViewer(
  announcement: AnnouncementAudienceFields,
  viewer: AnnouncementViewer
): boolean {
  const audience = announcement.targetAudience || "all"

  if (!viewer.userId) {
    return audience === "all" && announcement.showToGuests === true
  }

  if (audience === "all") return true
  if (audience === "specific") {
    return (announcement.targetUserIds ?? []).includes(viewer.userId)
  }
  return audience === viewer.tier
}
