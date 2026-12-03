#!/bin/sh
# Installs a git pre-commit hook that refreshes the version stamp in index.html
# (tools/stamp.py) and adds it to the commit, so every deploy loads cleanly.
# Run once per clone:  sh tools/install-hooks.sh
cd "$(dirname "$0")/.." || exit 1
hook=.git/hooks/pre-commit
cat > "$hook" <<'EOF'
#!/bin/sh
# refresh ?v= version stamps in index.html (see tools/stamp.py)
python3 tools/stamp.py >/dev/null || exit 1
git add index.html
EOF
chmod +x "$hook"
echo "pre-commit hook installed: $hook"
