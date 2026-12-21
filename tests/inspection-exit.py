"""Exit reporting must survive cleanup without copying private diagnostic data."""
from pathlib import Path
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "Desktop"))
from inspection import record_game_exit


with tempfile.TemporaryDirectory() as folder:
    root = Path(folder)
    output = root / "reports"
    def record(code):
        return record_game_exit(root, output, code, "PAK and save", 15.231, "test")

    assert not record(0) and not output.exists()
    path = Path(record(3221225477))
    assert "0xC0000005" in path.read_text(encoding="utf-8")
    context = root / "Profile/Saved/Crashes/fixture/CrashContext.runtime-xml"
    context.parent.mkdir(parents=True)
    context.write_text("""<FGenericCrashContext><RuntimeProperties>
      <ErrorMessage>EXCEPTION_ACCESS_VIOLATION in private-folder</ErrorMessage>
      <CommandLine>-UserDir=private-folder</CommandLine>
      <PCallStack>UnderTheSandREDUX-Win64-Shipping 0x4024 + 0x12ab</PCallStack>
    </RuntimeProperties></FGenericCrashContext>""")
    text = Path(record(0)).read_text(encoding="utf-8")
    assert "EXCEPTION_ACCESS_VIOLATION" in text and "0x12ab" in text
    assert "private-folder" not in text and "CommandLine" not in text
    context.write_text("<truncated")
    assert "could not be read" in Path(record(1)).read_text(encoding="utf-8")
    context.unlink()
    assert not record(0) and path.is_file()
print("Game exit summaries, missing and truncated contexts and private field filtering passed.")
