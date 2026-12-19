export function exportToCsv(filename, rows) {
  var jsonObject = JSON.stringify(rows);

  function convertToCSV(objArray) {
    var array = typeof objArray !== "object" ? JSON.parse(objArray) : objArray;
    var names = [];
    var seen = {};
    array.forEach(function(row) {
      Object.keys(row).forEach(function(key) {
        if (!seen[key]) {
          seen[key] = true;
          names.push(key);
        }
      });
    });

    function field(value) {
      if (value === null || value === undefined) return "";
      var s = String(value);
      return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }

    var str = names.map(field).join(",") + "\r\n";
    for (var i = 0; i < array.length; i++) {
      str += names.map(function(key) { return field(array[i][key]); }).join(",") + "\r\n";
    }

    return str;
  }

  var csvFile = convertToCSV(jsonObject);
  var blob = new Blob([csvFile], { type: "text/csv;charset=utf-8;" });
  var link = document.createElement("a");

  if (link.download !== undefined) {
    var url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
