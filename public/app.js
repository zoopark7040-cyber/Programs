
const $ = id => document.getElementById(id);

let editor;
let programs = [];
let tabs = [];
let activeTabId = null;
let nextTabId = 1;
let activeFilter = "all";
let afterLoginAction = "library";

const languages = {
  python: "python",
  java: "java",
  c: "c"
};

const starter = {
  python: 'name = input("Enter your name: ")\nprint("Hello", name)\n',

  java: 'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        System.out.print("Enter your name: ");\n        String name = sc.nextLine();\n        System.out.println("Hello " + name);\n    }\n}\n',

  c: '#include <stdio.h>\n\nint main() {\n    char name[100];\n    printf("Enter your name: ");\n    scanf("%99s", name);\n    printf("Hello %s\\n", name);\n    return 0;\n}\n'
};


function renderPrograms() {
  const query = $("search").value.toLowerCase();

  const list = programs.filter(program =>
    (activeFilter === "all" || program.language === activeFilter) &&
    `${program.title} ${program.category}`.toLowerCase().includes(query)
  );

  $("programList").innerHTML = "";

  if (!list.length) {
    $("programList").innerHTML =
      '<div class="empty">No saved programs found.</div>';
    return;
  }

  list.forEach(program => {
    const element = document.createElement("div");
    element.className = "program-card";

    const title = document.createElement("strong");
    title.textContent = program.title;

    const meta = document.createElement("small");
    meta.textContent =
      `${program.language.toUpperCase()} · ${program.category || "General"}`;

    const deleteButton = document.createElement("button");
    deleteButton.textContent = "Delete";
    deleteButton.type = "button";
    deleteButton.style.marginTop = "10px";

    deleteButton.onclick = async event => {
      event.stopPropagation();

      if (!confirm(`Are you sure you want to delete "${program.title}"?`)) {
        return;
      }

      try {
        await api("/api/programs/" + program._id, {
          method: "DELETE"
        });

        programs = programs.filter(
          item => item._id !== program._id
        );

        renderPrograms();
        toast("Program deleted successfully.");
      } catch (error) {
        toast(error.message);
      }
    };

    element.append(title, meta, deleteButton);

    element.onclick = () => {
      showApp();
      createTab(
        program.code,
        program.language,
        program.title,
        program._id
      );
    };

    $("programList").append(element);
  });
}


  tabs.push(tab);
  switchTab(tab.tabId);
}

function getActiveTab() {
  return tabs.find(tab => tab.tabId === activeTabId);
}

function updateCurrentTab() {
  const tab = getActiveTab();
  if (!tab || !editor) return;

  tab.code = editor.getValue();
  tab.language = $("language").value;
  tab.title = $("editorTitle").textContent;
  tab.stdin = $("stdin").value;
  tab.output = $("output").textContent;
  tab.status = $("runStatus").textContent;
}

function switchTab(id) {
  if (!editor) return;

  updateCurrentTab();

  const tab = tabs.find(item => item.tabId === id);
  if (!tab) return;

  activeTabId = id;

  editor.setValue(tab.code);
  monaco.editor.setModelLanguage(
    editor.getModel(),
    languages[tab.language]
  );

  $("language").value = tab.language;
  $("editorTitle").textContent = tab.title;
  $("stdin").value = tab.stdin;
  $("output").textContent = tab.output;
  $("runStatus").textContent = tab.status;

  renderTabs();
}

function renderTabs() {
  const container = $("programTabs");
  container.innerHTML = "";

  tabs.forEach(tab => {
    const item = document.createElement("div");
    item.className = "program-tab";

    if (tab.tabId === activeTabId) {
      item.classList.add("active");
    }

    const name = document.createElement("button");
    name.className = "tab-name";
    name.textContent = tab.title;
    name.onclick = () => switchTab(tab.tabId);

    const close = document.createElement("button");
    close.className = "tab-close";
    close.textContent = "×";
    close.title = "Close tab";

    close.onclick = event => {
      event.stopPropagation();
      closeTab(tab.tabId);
    };

    item.append(name, close);
    container.append(item);
  });

  const add = document.createElement("button");
  add.className = "add-tab";
  add.textContent = "+";
  add.title = "New program";
  add.onclick = newTab;

  container.append(add);
}

function newTab() {
  updateCurrentTab();
  createTab(starter.python, "python", "Program " + nextTabId);
}

function closeTab(id) {
  const index = tabs.findIndex(tab => tab.tabId === id);
  if (index === -1) return;

  const wasActive = activeTabId === id;
  tabs.splice(index, 1);

  if (!tabs.length) {
    createTab(starter.python, "python", "Program " + nextTabId);
    return;
  }

  if (wasActive) {
    const next = tabs[Math.min(index, tabs.length - 1)];
    activeTabId = null;
    switchTab(next.tabId);
  } else {
    renderTabs();
  }
}

function showLogin() {
  $("login").classList.remove("hidden");
  $("app").classList.add("hidden");
  $("loginError").textContent = "";
  $("pin").value = "";
  $("pin").focus();
}

function showApp() {
  $("login").classList.add("hidden");
  $("app").classList.remove("hidden");
  $("library").classList.add("hidden");
  $("compiler").classList.remove("hidden");
}

function showLibrary() {
  $("compiler").classList.add("hidden");
  $("library").classList.remove("hidden");
}

function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.remove("hidden");
  setTimeout(() => $("toast").classList.add("hidden"), 2600);
}

async function api(url, opts = {}) {
  const response = await fetch(url, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      ...(opts.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Request failed");
  }

  return data;
}

function initEditor() {
  if (editor) return;

  require.config({
    paths: {
      vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.52.2/min/vs"
    }
  });

  require(["vs/editor/editor.main"], () => {
    editor = monaco.editor.create($("editor"), {
      value: starter.python,
      language: "python",
      theme: "vs-dark",
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize: 13,
      tabSize: 4,
      scrollBeyondLastLine: false
    });

    createTab(starter.python, "python", "Program 1");
  });
}

async function checkSession() {
  try {
    const session = await api("/api/session");
    return session.authenticated === true;
  } catch {
    return false;
  }
}

// Open saved programs
async function openLibrary() {
  try {
    programs = await api("/api/programs");
    renderPrograms();
    showLibrary();
  } catch (error) {
    toast(error.message);
  }
}

function renderPrograms() {
  const query = $("search").value.toLowerCase();

  const list = programs.filter(program =>
    (activeFilter === "all" || program.language === activeFilter) &&
    `${program.title} ${program.category}`.toLowerCase().includes(query)
  );

  $("programList").innerHTML = "";

  if (!list.length) {
    $("programList").innerHTML =
      '<div class="empty">No saved programs found.</div>';
    return;
  }

  list.forEach(program => {
    const element = document.createElement("div");
    element.className = "program-card";

    const title = document.createElement("strong");
    title.textContent = program.title;

    const meta = document.createElement("small");
    meta.textContent =
      `${program.language.toUpperCase()} · ${program.category || "General"}`;

    element.append(title, meta);

    element.onclick = () => {
      showApp();
      createTab(
        program.code,
        program.language,
        program.title,
        program._id
      );
    };

    $("programList").append(element);
  });
}

// Saved programs icon
$("savedPrograms").onclick = async () => {
  if (await checkSession()) {
    await openLibrary();
  } else {
    afterLoginAction = "library";
    showLogin();
  }
};

// PIN login
$("loginForm").onsubmit = async event => {
  event.preventDefault();

  $("loginError").textContent = "";

  try {
    await api("/api/login", {
      method: "POST",
      body: JSON.stringify({
        pin: $("pin").value
      })
    });

    $("pin").value = "";
    showApp();

    if (afterLoginAction === "save") {
      await saveProgram();
    } else {
      await openLibrary();
    }

  } catch (error) {
    $("loginError").textContent = error.message;
  }
};

// Cancel PIN screen
$("cancelLogin").onclick = () => showApp();

// Back to compiler
$("backCompiler").onclick = () => showApp();

// Lock library
$("logout").onclick = async () => {
  try {
    await api("/api/logout", { method: "POST" });
    showApp();
    toast("Library locked.");
  } catch (error) {
    toast(error.message);
  }
};

// New tab button
// Language change
$("language").onchange = () => {
  const tab = getActiveTab();
  if (!tab) return;

  tab.language = $("language").value;
  tab.code = starter[tab.language];
  tab.savedId = null;
  tab.title = "New program";

  editor.setValue(tab.code);
  monaco.editor.setModelLanguage(
    editor.getModel(),
    languages[tab.language]
  );

  $("editorTitle").textContent = tab.title;
  $("output").textContent = "Your program output will appear here.";
  $("stdin").value = "";
  $("runStatus").textContent = "";

  renderTabs();
};

// Search saved programs
$("search").oninput = renderPrograms;

// Filter saved programs
document.querySelectorAll(".filter").forEach(button => {
  button.onclick = () => {
    activeFilter = button.dataset.filter;

    document.querySelectorAll(".filter").forEach(item => {
      item.classList.toggle("active", item === button);
    });

    renderPrograms();
  };
});

// Copy code
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(editor.getValue());
    toast("Code copied.");
  } catch {
    toast("Unable to copy code.");
  }
};

// Clear input and output
$("clearConsole").onclick = () => {
  $("output").textContent = "";
  $("stdin").value = "";

  const tab = getActiveTab();
  if (tab) {
    tab.output = "";
    tab.stdin = "";
  }
};

// Save current program
async function saveProgram() {
  updateCurrentTab();

  const tab = getActiveTab();
  if (!tab) return;

  const title = prompt(
    "Program title:",
    tab.title === "Untitled program" ? "My program" : tab.title
  );

  if (!title || !title.trim()) return;

  const body = {
    title: title.trim(),
    language: tab.language,
    category: "General",
    code: tab.code,
    output: tab.output
  };

  try {
    let saved;

    if (tab.savedId) {
      saved = await api("/api/programs/" + tab.savedId, {
        method: "PUT",
        body: JSON.stringify(body)
      });
    } else {
      saved = await api("/api/programs", {
        method: "POST",
        body: JSON.stringify(body)
      });
    }

    tab.savedId = saved._id;
    tab.title = saved.title;
    $("editorTitle").textContent = saved.title;

    renderTabs();
    toast("Program saved.");

  } catch (error) {
    toast(error.message);
  }
}

$("save").onclick = async () => {
  if (await checkSession()) {
    await saveProgram();
  } else {
    afterLoginAction = "save";
    showLogin();
  }
};

// Run current program
$("run").onclick = async () => {
  updateCurrentTab();

  const tab = getActiveTab();
  if (!tab) return;

  const button = $("run");

  button.disabled = true;
  $("runStatus").textContent = "Running...";
  $("output").textContent = "";

  try {
    const result = await api("/api/run", {
      method: "POST",
      body: JSON.stringify({
        language: tab.language,
        code: tab.code,
        stdin: tab.stdin
      })
    });

    tab.output = [
      result.compile_output,
      result.output,
      result.stderr
    ].filter(Boolean).join("\n") || "(Program finished with no output.)";

    tab.status = result.code === 0
      ? "Finished."
      : `Finished (exit ${result.code}).`;

    $("output").textContent = tab.output;
    $("runStatus").textContent = tab.status;

  } catch (error) {
    tab.output = error.message;
    tab.status = "Execution failed.";

    $("output").textContent = tab.output;
    $("runStatus").textContent = tab.status;

  } finally {
    button.disabled = false;
  }
};

// Keep current tab input updated
$("stdin").oninput = () => {
  const tab = getActiveTab();
  if (tab) tab.stdin = $("stdin").value;
};

// Start compiler directly
showApp();
initEditor();
