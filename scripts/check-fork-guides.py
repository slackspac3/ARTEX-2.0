#!/usr/bin/env python3
"""Check ARTEX fork guides locally. No network access or installed packages needed."""

from functools import lru_cache
from pathlib import Path
from posixpath import normpath
import re
import sys
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parents[1]
FORK = "https://github.com/slackspac3/ARTEX-2.0"
# Explicit entries catch accidentally deleted translations and packaged guides.
GUIDES = {
    Path("reporting/README.md"),
    Path("deploy/helm/artex/README.md"),
    Path("docs/testing-coverage.md"),
    Path("docs/package-maintenance.md"),
    Path("docs/dependency-remediation.md"),
    Path("docs/reporting-database-migration.md"),
    Path("testing/release/integrations/README.md"),
    Path("testing/release/reliability/README.md"),
    Path("CHANGELOG.md"),
    *(Path("docs") / f"{name}.md" for name in (
        "assessment-review", "assurance-center", "fork-differences", "local-accounts",
        "red-team-workspaces", "reporting-faq", "reporting-verification",
    )),
}
for stem, languages in (
    ("README", ("de", "id")),
    ("INSTALL", ("de", "id", "ja", "ru")),
    ("CONTRIBUTING", ("de", "ja", "ru")),
    ("SECURITY", ("de", "ja", "ru")),
):
    GUIDES.add(Path(f"{stem}.md"))
    GUIDES.update(Path(f"{stem}.{lang}.md") for lang in languages)
    GUIDES.update(file.relative_to(ROOT) for file in ROOT.glob(stem + ".*.md"))
GUIDES.update(file.relative_to(ROOT) for file in (ROOT / "docs").glob("*.md"))

# Inline links (including images), reference definitions and HTML links in the guides.
LINK = re.compile(
    r"""(?:\]\(\s*|^ {0,3}\[[^\]]+\]:\s*)(?:<([^>]+)>|((?:[^\s()]|\([^()]*\))+))"""
    r"""|<(?:a|img)\s+[^>]*?(?:href|src)=["']([^"']+)["']""", re.I
)
FENCE = re.compile(r"^ {0,3}(`{3,}|~{3,})")
HEADING = re.compile(r"^ {0,3}#{1,6}\s+(.+)")


@lru_cache(maxsize=None)
def lines(file):
    return (ROOT / file).read_text(encoding="utf-8-sig").splitlines()


def markdown(file):
    fence = ""
    for number, line in enumerate(lines(file), 1):
        if fence:
            if line.strip().startswith(fence) and not line.strip().rstrip(fence[0]):
                fence = ""
        elif match := FENCE.match(line):
            fence = match[1]
        else:
            yield number, line


@lru_cache(maxsize=None)
def anchors(file):
    result = set()
    for _, line in markdown(file):
        result.update(re.findall(r"""<(?:a|h[1-6])\s+(?:id|name)=["']([^"']+)""", line))
        match = HEADING.match(line)
        if not match:
            continue
        # GitHub strips punctuation, retains Unicode letters and numbers, and
        # suffixes the second occurrence of a heading with -1, then -2, etc.
        title = re.sub(r"\[([^]]+)\]\([^)]+\)", r"\1", match[1])
        title = re.sub(r"\s+#+\s*$", "", title).strip().lower()
        base = re.sub(r"[^\w -]", "", title).replace(" ", "-")
        slug, serial = base, 0
        while slug in result:
            serial += 1
            slug = f"{base}-{serial}"
        result.add(slug)
    return result


@lru_cache(maxsize=None)
def child_names(directory):
    return {child.name for child in directory.iterdir()} if directory.is_dir() else set()


@lru_cache(maxsize=None)
def exact_path(spelling):
    """Cache by string. Windows Path objects compare equal even with different case."""
    current = ROOT
    for part in Path(spelling).parts:
        if part not in child_names(current):
            return False
        current /= part
    return current.exists() and (current == ROOT or ROOT in current.resolve().parents)


def local_target(source, url):
    if url.startswith(FORK + "/blob/main/"):
        source = Path("README.md")
        url = url[len(FORK + "/blob/main/"):]
    parts = urlsplit(url)
    if parts.scheme or parts.netloc:
        return None
    path = unquote(parts.path)
    if not path:
        return source, unquote(parts.fragment)
    if "\\" in path or path.startswith("/"):
        raise ValueError("expected a repository-relative path")
    # Resolve ".." lexically first so Windows cannot silently repair a case typo.
    target = Path(normpath((source.parent / path).as_posix()))
    if target.anchor or ".." in target.parts:
        raise ValueError("path escapes checkout")
    return target, unquote(parts.fragment)


def check():
    errors = []
    links = sections = 0
    for source in sorted(GUIDES):
        if not exact_path(source.as_posix()):
            errors.append(f"{source}: missing guide")
            continue
        for number, line in markdown(source):
            line = re.sub(r"`+[^`]+`+", "", line)
            for match in LINK.finditer(line):
                url = next(value for value in match.groups() if value is not None)
                try:
                    target = local_target(source, url)
                    if target is None:
                        continue
                    file, fragment = target
                    links += 1
                    if not exact_path(file.as_posix()):
                        raise ValueError("missing target or filename case mismatch")
                    if fragment and file.suffix == ".md":
                        sections += 1
                        if fragment not in anchors(file):
                            raise ValueError("missing section")
                except ValueError as problem:
                    errors.append(f"{source}:{number}: {problem} in {url}")
        if ((source.parent == Path(".") and source.name.startswith(("INSTALL.", "README.")))
                or source in (Path("reporting/README.md"), Path("docs/install-video-script.md"))):
            content = lines(source)
            clones = [i for i, line in enumerate(content) if line.startswith("git clone ")]
            if not clones:
                errors.append(f"{source}: missing fork checkout")
            for i in clones:
                command = content[i].split()
                url = FORK + ".git"
                if url not in command:
                    errors.append(f"{source}:{i + 1}: expected fork checkout from {url}")
                    continue
                directory = command[-1] if command[-1] != url else "ARTEX-2.0"
                if i + 1 >= len(content) or content[i + 1].strip() != f"cd {directory}":
                    errors.append(f"{source}:{i + 2}: checkout directory should be {directory}")
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    print(f"Passed {len(GUIDES)} guides, {links} local references and {sections} section links.")
    return 0


if __name__ == "__main__":
    sys.exit(check())
