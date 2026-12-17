# ACMS Phase 4 — Educational Video & Training Platform Design

**Project**: ACMS-STAGE64.28  
**Path**: `C:\Users\PC\Desktop\New folder\ACMS-STAGE64.28`  
**Date**: 2026-12-17  
**Status**: DESIGN ONLY — Implementation NOT started (pending review and approval)

---

## Part B — Phase 4 Educational Video Platform Audit

### B.1 Existing Repository Inspection

**Finding**: No educational video or training module exists in the repository.

**Searched patterns**: `educational`, `training module`, `tutorial video`, `course`, `lesson`, `lecture` — no matches in source, config, or documentation files.

**Existing video-related files** (identity verification ONLY, NOT educational):
- `lib/identity/video-verification.ts` — identity verification video challenge
- `lib/identity/video-gate.ts` — identity verification gate
- `app/api/auth/...` — no video endpoints

**Prisma models related to video** (identity verification only):
- `FaceProfile` (line 857)
- `FaceChallenge` (line 872)
- `BiometricEvidence` (line 898)

**Conclusion**: Phase 4 requires creating entirely new models, routes, and components. No existing code to reuse except the auth/RBAC layer and storage patterns.

### B.2 Design Principles

1. **Identity-verification videos separate from educational videos** — distinct storage paths, distinct database tables, distinct access policies
2. **Shared web + Android access** — same API contract, same metadata, same progress tracking
3. **Fail-closed security** — unauthorized access denied by default, no video metadata leaked to unauthenticated users
4. **Multilingual support** — Persian (fa), Dari (prs), Pashto (ps), English (en) for all metadata and subtitles
5. **Resume playback** — last-watched position stored per user per video, synchronized across web and Android
6. **HLS streaming** — adaptive bitrate for variable network conditions on mobile
7. **Role-based access** — courses and videos gated by RBAC permissions

---

## Part C — Database and API Design

### C.1 Prisma Schema Additions

**No existing models conflict** — none of the proposed model names exist in `prisma/schema.prisma` (45 models verified, none are Course, CourseCategory, EducationalVideo, VideoSubtitle, CourseEnrollment, VideoProgress, CourseCompletion).

```prisma
// ======================= Phase 4: Educational Video Platform =======================

model CourseCategory {
  id          String   @id @default(cuid())
  code        String   @unique
  title       String
  titleFa     String?
  titlePrs    String?
  titlePs     String?
  titleEn     String?
  description String?
  descriptionFa String?
  descriptionPrs String?
  descriptionPs String?
  descriptionEn String?
  sortOrder   Int      @default(0)
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  courses     Course[]

  @@index([code])
  @@index([isActive])
}

model Course {
  id            String      @id @default(cuid())
  code          String      @unique
  categoryId    String
  title         String
  titleFa       String?
  titlePrs      String?
  titlePs       String?
  titleEn       String?
  description   String?
  descriptionFa String?
  descriptionPrs String?
  descriptionPs String?
  descriptionEn String?
  difficulty    String      @default("beginner") // beginner, intermediate, advanced
  estimatedMinutes Int      @default(0)
  isPublished   Boolean     @default(false)
  isMandatory   Boolean     @default(false)
  requiresCert  Boolean     @default(false)
  minRole       String      @default("CITIZEN") // CITIZEN, STAFF, CONSULAR_ADMIN, SUPER_ADMIN
  createdAt     DateTime    @default(now())
  updatedAt     DateTime    @updatedAt
  publishedAt   DateTime?

  category      CourseCategory  @relation(fields: [categoryId], references: [id])
  videos        EducationalVideo[]
  enrollments   CourseEnrollment[]
  completions   CourseCompletion[]

  @@index([code])
  @@index([categoryId])
  @@index([isPublished])
  @@index([minRole])
}

model EducationalVideo {
  id            String   @id @default(cuid())
  courseId      String
  code          String   @unique
  title         String
  titleFa       String?
  titlePrs      String?
  titlePs       String?
  titleEn       String?
  description   String?
  descriptionFa String?
  descriptionPrs String?
  descriptionPs String?
  descriptionEn String?
  sortOrder     Int      @default(0)
  durationSec   Int      // video duration in seconds
  hlsManifestUrl String? // URL to .m3u8 manifest (null = MP4 fallback)
  mp4Url        String? // direct MP4 URL (fallback)
  thumbnailUrl  String?
  isFree        Boolean  @default(false) // preview without enrollment
  minRole       String   @default("CITIZEN")
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  course        Course      @relation(fields: [courseId], references: [id])
  subtitles     VideoSubtitle[]
  progress      VideoProgress[]

  @@index([courseId])
  @@index([code])
  @@index([sortOrder])
}

model VideoSubtitle {
  id        String   @id @default(cuid())
  videoId   String
  language  String   // fa, prs, ps, en
  kind      String   @default("subtitles") // subtitles, captions, descriptions
  url       String   // URL to .vtt file
  isAuto    Boolean  @default(false) // auto-generated vs human-reviewed
  createdAt DateTime @default(now())

  video     EducationalVideo @relation(fields: [videoId], references: [id])

  @@index([videoId])
  @@index([language])
  @@index([videoId, language], { unique: true })
}

model CourseEnrollment {
  id        String   @id @default(cuid())
  userId    String
  courseId  String
  enrolledAt DateTime @default(now())
  completedAt DateTime?
  progressPct Int      @default(0) // 0-100

  user      User       @relation(fields: [userId], references: [id])
  course    Course     @relation(fields: [courseId], references: [id])

  @@index([userId])
  @@index([courseId])
  @@index([userId, courseId], { unique: true })
  @@index([completedAt])
}

model VideoProgress {
  id             String   @id @default(cuid())
  userId         String
  videoId        String
  watchedSec     Int      @default(0)
  lastWatchedSec Int      @default(0) // resume position
  completed      Boolean  @default(false)
  completedAt    DateTime?
  updatedAt      DateTime @updatedAt

  user   User            @relation(fields: [userId], references: [id])
  video  EducationalVideo @relation(fields: [videoId], references: [id])

  @@index([userId])
  @@index([videoId])
  @@index([userId, videoId], { unique: true })
}

model CourseCompletion {
  id          String   @id @default(cuid())
  userId      String
  courseId    String
  completedAt DateTime @default(now())
  certificateId String? @unique // reference to issued certificate
  scorePct    Int?     // if assessment exists

  user   User   @relation(fields: [userId], references: [id])
  course Course @relation(fields: [courseId], references: [id])

  @@index([userId])
  @@index([courseId])
  @@index([userId, courseId], { unique: true })
}
```

### C.2 Storage Strategy

| Content Type | Storage Path | Access Control | Format |
|-------------|-------------|----------------|--------|
| Educational videos | `/storage/educational/videos/{courseCode}/{videoCode}/` | Signed URLs only | HLS (.m3u8 + .ts segments) + MP4 fallback |
| Subtitles | `/storage/educational/subtitles/{videoCode}/{lang}.vtt` | Public (with video access) | WebVTT |
| Thumbnails | `/storage/educational/thumbs/{videoCode}.jpg` | Public | JPEG |
| Identity verification videos | `/storage/identity/verification/{userId}/` | Separate, existing | MP4 (existing) |

**Security**: Educational video URLs are time-limited signed URLs generated per-request. No direct public access to storage bucket. Identity verification videos stored in completely separate prefix with different access policy.

### C.3 Versioned API Definitions (v1)

All endpoints under `/api/educational/v1/`. Authentication: Bearer token (web: HTTP-only cookie, mobile: expo-secure-store). Authorization via `requirePerm()` / `can()`.

#### C.3.1 Course Listing

```
GET /api/educational/v1/courses
Auth: Required (any authenticated user)
Query: categoryId?, isPublished?, minRole?
Response: 200 { courses: CourseListItem[], total: number }
```

CourseListItem: `{ id, code, title, titleFa, titlePrs, titlePs, titleEn, description, difficulty, estimatedMinutes, isPublished, isMandatory, minRole, categoryCode, categoryTitle, videoCount, enrollmentStatus, progressPct }`

#### C.3.2 Course Details

```
GET /api/educational/v1/courses/:code
Auth: Required
Response: 200 { course, videos: VideoListItem[], userProgress: { enrolled, progressPct, completedAt } }
```

VideoListItem: `{ id, code, title, titleFa, titlePrs, titlePs, titleEn, sortOrder, durationSec, isFree, hasSubtitles: { fa, prs, ps, en }, lastWatchedSec, completed }`

#### C.3.3 Video Playback Authorization

```
GET /api/educational/v1/videos/:code/playback
Auth: Required
Response: 200 { hlsManifestUrl, mp4Url, subtitles: { lang: url }[], thumbnailUrl, durationSec, signedUrlExpiresAt }
```

Signed URLs are short-lived (15 minutes). HLS manifest URL proxied through Next.js with signed token validation. Free videos accessible without enrollment; paid/enrollment-required videos check `CourseEnrollment`.

#### C.3.4 Progress Synchronization

```
GET /api/educational/v1/progress
Auth: Required
Response: 200 { videos: [{ videoId, watchedSec, lastWatchedSec, completed, completedAt, updatedAt }] }

POST /api/educational/v1/progress/:videoId
Auth: Required
Body: { watchedSec: number, lastWatchedSec: number, completed?: boolean }
Response: 200 { ok: true, updatedAt }
```

Progress is synchronized between web and Android via the same API. Client sends heartbeat every 30 seconds during playback. `lastWatchedSec` is the resume position.

#### C.3.5 Course Completion

```
POST /api/educational/v1/courses/:code/complete
Auth: Required
Precondition: All videos in course completed (VideoProgress.completed = true for all)
Response: 200 { courseId, completedAt, certificateId? }

GET /api/educational/v1/completions
Auth: Required
Response: 200 { completions: [{ courseId, courseTitle, completedAt, certificateId? }] }
```

Certificate issued only if `Course.requiresCert === true`. Certificate ID references external certificate service (or generated PDF stored in `/storage/certificates/`).

#### C.3.6 Administrative Video Management

```
GET    /api/educational/v1/admin/courses           — List all courses (admin only)
POST   /api/educational/v1/admin/courses           — Create course (admin only)
PATCH  /api/educational/v1/admin/courses/:code     — Update course (admin only)
DELETE /api/educational/v1/admin/courses/:code     — Delete course (admin only, fail if enrollments exist)

POST   /api/educational/v1/admin/videos            — Upload video (admin only)
PATCH  /api/educational/v1/admin/videos/:code      — Update video metadata (admin only)
DELETE /api/educational/v1/admin/videos/:code      — Delete video (admin only)

POST   /api/educational/v1/admin/videos/:code/subtitles — Upload subtitle file (admin only)
DELETE /api/educational/v1/admin/videos/:code/subtitles/:lang — Delete subtitle (admin only)

GET    /api/educational/v1/admin/progress          — User progress reports (admin only)
GET    /api/educational/v1/admin/completions       — Course completion reports (admin only)
```

Admin requires `it.manage` or `edu.manage` permission. Video upload accepts MP4 or HLS source; system generates HLS manifest and thumbnails server-side.

### C.4 Audit Logs

All educational platform actions audited via existing `audit()` function in `lib/auth.ts`:

| Action | Event Name | Data |
|--------|-----------|------|
| Video playback start | `EDU_VIDEO_PLAY` | `{ userId, videoId, courseId, ipHash }` |
| Progress update | `EDU_PROGRESS_UPDATE` | `{ userId, videoId, watchedSec, completed }` |
| Course enrollment | `EDU_ENROLL` | `{ userId, courseId }` |
| Course completion | `EDU_COMPLETE` | `{ userId, courseId, certificateId }` |
| Admin upload | `EDU_ADMIN_VIDEO_UPLOAD` | `{ userId, videoId, courseId }` |
| Admin subtitle upload | `EDU_ADMIN_SUBTITLE_UPLOAD` | `{ userId, videoId, language }` |

### C.5 Multilingual Support

| Field | Languages | Storage |
|-------|-----------|---------|
| Course title/description | fa, prs, ps, en | Separate columns per language |
| Video title/description | fa, prs, ps, en | Separate columns per language |
| Subtitles | fa, prs, ps, en | `.vtt` files per language per video |
| UI labels | fa, prs, ps, en | Existing i18n system (next-i18next or similar) |

Language negotiation: `Accept-Language` header or user preference stored in `User` model. Default: `fa` (Persian).

### C.6 Access Control Matrix

| Role | Browse Courses | Enroll | Watch Free Videos | Watch Enrolled Videos | Admin Upload | View Progress Reports |
|------|---------------|--------|-------------------|----------------------|--------------|----------------------|
| CITIZEN | ✅ | ✅ | ✅ | ✅ (enrolled only) | ❌ | ❌ (own only) |
| STAFF | ✅ | ✅ | ✅ | ✅ (enrolled only) | ❌ | ❌ (own only) |
| CONSULAR_ADMIN | ✅ | ✅ | ✅ | ✅ (enrolled only) | ❌ | ❌ (own only) |
| IT_ADMIN / SUPER_ADMIN | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

---

## Part D — Deliverables

### D.1 Created Reports

1. **`reports/PHASE3-FINAL-VERIFICATION.md`** — Phase 3 final verification (complete)
2. **`reports/PHASE4-EDUCATIONAL-VIDEO-DESIGN.md`** — Phase 4 design (this document)

### D.2 Updated OpenAPI Contract

**Created**: `contracts/openapi-mobile.yaml` — versioned OpenAPI 3.1.0 contract for all 10 mobile endpoints. No corrections required to existing `contracts/openapi.yaml` or `docs/openapi.yaml`.

### D.3 Phase 4 Implementation Plan (Pending Approval)

**Step 1**: Add Prisma models to `prisma/schema.prisma` (CourseCategory, Course, EducationalVideo, VideoSubtitle, CourseEnrollment, VideoProgress, CourseCompletion)

**Step 2**: Run `db:generate` and `db:push` (SQLite dev) to create tables

**Step 3**: Create API routes under `app/api/educational/v1/`

**Step 4**: Create video storage and signed URL service

**Step 5**: Create web UI components (course catalog, video player, progress dashboard, admin upload)

**Step 6**: Create Android Expo screens (course catalog, video player with HLS, progress sync)

**Step 7**: Write tests and run verification

---

**Status**: Design complete. Awaiting review and approval before implementation begins.
