# 🔐 GitHub Upload Security Checklist

## Before Pushing to GitHub

Follow this checklist to ensure your API keys and sensitive information remain secure:

### ✅ Pre-Upload Checklist

- [ ] `.env` file is listed in `.gitignore`
- [ ] `.env` file has NEVER been committed to git
- [ ] `.env.example` file contains only placeholder values (no real keys)
- [ ] No API keys are hardcoded in `server.js` or other code files
- [ ] `ngrok.exe` is in `.gitignore`
- [ ] `node_modules/` is in `.gitignore`
- [ ] No sensitive customer data is committed

### 🔍 Verify No Secrets in Code

Run these checks before pushing:

1. **Search for potential API keys in code:**
   ```bash
   # Search for common API key patterns
   grep -r "sk-" . --exclude-dir=node_modules
   grep -r "OPENAI_API_KEY" . --exclude-dir=node_modules
   grep -r "DEEPGRAM_API_KEY" . --exclude-dir=node_modules
   grep -r "TWILIO" . --exclude-dir=node_modules
   ```

2. **Verify .env is ignored:**
   ```bash
   git status --ignored
   # .env should appear under "Ignored files"
   ```

3. **Check what will be committed:**
   ```bash
   git status
   # .env should NOT appear in the list
   ```

### 🚨 If You Already Committed .env

If you accidentally committed your `.env` file with API keys:

1. **Remove from git history:**
   ```bash
   git rm --cached .env
   git commit -m "Remove .env from tracking"
   ```

2. **IMMEDIATELY rotate ALL API keys:**
   - OpenAI API key
   - Deepgram API key
   - Twilio Account SID and Auth Token
   - Supabase keys

3. **Clean git history (if already pushed):**
   ```bash
   # Use git filter-branch or BFG Repo-Cleaner
   # See: https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository
   ```

### 📤 Safe Files to Commit

These files are SAFE to commit:
- ✅ `README.md`
- ✅ `.env.example` (with placeholders only)
- ✅ `.gitignore`
- ✅ `package.json`
- ✅ `package-lock.json`
- ✅ `server.js` (if no hardcoded keys)
- ✅ `*.md` files (documentation)
- ✅ `.sql` files (database schema, no real data)

### 🚫 NEVER Commit

These files should NEVER be committed:
- ❌ `.env` (contains real API keys)
- ❌ Any file with "secret", "key", "token" in the name
- ❌ `ngrok.exe` (large binary)
- ❌ `node_modules/` (dependencies)
- ❌ Log files with customer data

### 🔐 Additional Security Measures

1. **Enable 2FA on GitHub**
2. **Use GitHub secret scanning** (automatically enabled on public repos)
3. **Review collaborators** who have access
4. **Set repository to private** if handling sensitive business logic
5. **Never share `.env` via chat, email, or screenshots**

### 📝 Sample Git Workflow

```bash
# 1. Initialize git (if not already done)
git init

# 2. Ensure .gitignore is set up
cat .gitignore  # Should include .env

# 3. Check status
git status

# 4. Add safe files
git add README.md .gitignore .env.example package.json server.js

# 5. Verify .env is NOT staged
git status  # .env should not appear

# 6. Commit
git commit -m "Initial commit: Voice bot for rental services"

# 7. Add remote
git remote add origin https://github.com/yourusername/voice-bot.git

# 8. Push
git push -u origin main
```

### ✅ Final Verification

Before pushing, run:

```bash
# See what will be uploaded
git ls-files

# .env should NOT be in this list!
```

---

## ⚠️ REMINDER

**Your `.env` file contains:**
- OpenAI API key → Access to your GPT-4 account
- Deepgram API key → Access to voice services
- Twilio credentials → Ability to make calls and send SMS
- Supabase credentials → Access to your database

**If exposed, attackers can:**
- Rack up charges on your accounts
- Access sensitive customer data
- Make unauthorized API calls
- Compromise your entire system

**Always keep your API keys private!**
