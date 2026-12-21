
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT,
    "passwordHash" TEXT,
    "isGuest" BOOLEAN NOT NULL DEFAULT false,
    "displayName" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "level" INTEGER NOT NULL DEFAULT 1,
    "title" TEXT NOT NULL DEFAULT 'Curious Mind',
    "streakCurrent" INTEGER NOT NULL DEFAULT 0,
    "streakBest" INTEGER NOT NULL DEFAULT 0,
    "lastPlayedDay" TEXT
);
INSERT INTO "new_User" ("createdAt", "displayName", "email", "id", "lastPlayedDay", "level", "passwordHash", "streakBest", "streakCurrent", "title", "xp") SELECT "createdAt", "displayName", "email", "id", "lastPlayedDay", "level", "passwordHash", "streakBest", "streakCurrent", "title", "xp" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE INDEX "User_xp_idx" ON "User"("xp");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

