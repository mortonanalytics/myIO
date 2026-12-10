import { describe, expect, test, vi, beforeEach, afterEach } from "vitest";
import { exportToCsv } from "../../inst/htmlwidgets/myIO/src/utils/export-csv.js";

describe("exportToCsv", function() {
  beforeEach(function() {
    // Mock URL.createObjectURL and revokeObjectURL
    globalThis.URL.createObjectURL = vi.fn(function() { return "blob:test"; });
    globalThis.URL.revokeObjectURL = vi.fn();
  });

  test("generates CSV content and triggers download", function() {
    var clickSpy = vi.fn();
    var appendSpy = vi.fn();
    var removeSpy = vi.fn();

    vi.spyOn(document, "createElement").mockReturnValue({
      download: "",
      setAttribute: vi.fn(),
      style: {},
      click: clickSpy
    });
    vi.spyOn(document.body, "appendChild").mockImplementation(appendSpy);
    vi.spyOn(document.body, "removeChild").mockImplementation(removeSpy);

    var rows = [
      { name: "Alice", age: 30 },
      { name: "Bob", age: 25 }
    ];

    exportToCsv("test.csv", rows);

    expect(clickSpy).toHaveBeenCalledOnce();
    expect(appendSpy).toHaveBeenCalledOnce();
    expect(removeSpy).toHaveBeenCalledOnce();

    vi.restoreAllMocks();
  });

  test("handles single row data", function() {
    var clickSpy = vi.fn();
    vi.spyOn(document, "createElement").mockReturnValue({
      download: "",
      setAttribute: vi.fn(),
      style: {},
      click: clickSpy
    });
    vi.spyOn(document.body, "appendChild").mockImplementation(function() {});
    vi.spyOn(document.body, "removeChild").mockImplementation(function() {});

    exportToCsv("single.csv", [{ x: 1, y: 2 }]);
    expect(clickSpy).toHaveBeenCalledOnce();

    vi.restoreAllMocks();
  });
});

describe("exportToCsv content", function() {
  var csv;
  var OriginalBlob = globalThis.Blob;

  beforeEach(function() {
    csv = undefined;
    globalThis.URL.createObjectURL = vi.fn(function() { return "blob:test"; });
    globalThis.Blob = function(parts) { csv = parts.join(""); };
    vi.spyOn(document, "createElement").mockReturnValue({
      download: "",
      setAttribute: vi.fn(),
      style: {},
      click: vi.fn()
    });
    vi.spyOn(document.body, "appendChild").mockImplementation(function() {});
    vi.spyOn(document.body, "removeChild").mockImplementation(function() {});
  });

  afterEach(function() {
    globalThis.Blob = OriginalBlob;
    vi.restoreAllMocks();
  });

  test("plain rows are unchanged", function() {
    exportToCsv("a.csv", [{ name: "Alice", age: 30 }, { name: "Bob", age: 25 }]);
    expect(csv).toBe("name,age\r\nAlice,30\r\nBob,25\r\n");
  });

  test("quotes fields containing comma, quote, CR or LF", function() {
    exportToCsv("a.csv", [
      { name: "Smith, John", note: 'say "hi"' },
      { name: "B", note: "line1\nline2" },
      { name: "C", note: "a\rb" }
    ]);
    expect(csv).toBe(
      'name,note\r\n"Smith, John","say ""hi"""\r\nB,"line1\nline2"\r\nC,"a\rb"\r\n'
    );
  });

  test("null and undefined become empty fields", function() {
    exportToCsv("a.csv", [{ x: 1, y: null }, { x: undefined, y: 2 }]);
    expect(csv).toBe("x,y\r\n1,\r\n,2\r\n");
  });

  test("rows with different keys align under the union header", function() {
    exportToCsv("a.csv", [
      { x: 1, y: 2 },
      { date: "2024-01-01", value: 5, group: "g" },
      { y: 3, x: 4 }
    ]);
    expect(csv).toBe(
      "x,y,date,value,group\r\n1,2,,,\r\n,,2024-01-01,5,g\r\n4,3,,,\r\n"
    );
  });
});
