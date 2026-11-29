/** Deterministic, client-only command simulator. Never executes commands or makes network requests. */
type Mode = 'linux' | 'terraform';
type Simulator = { run: (command: string) => string; prompt: () => string; reset: () => void };
function linuxSimulator(): Simulator {
  let cwd = '/home/guest';
  const directoryChildren: Record<string, string[]> = {
    '/': ['bin', 'etc', 'home', 'tmp', 'usr', 'var'],
    '/home': ['guest'],
    '/home/guest': ['README.md', 'notes.txt', 'projects', 'scripts'],
    '/home/guest/projects': ['kubernetes', 'terraform', 'hello.sh'],
    '/home/guest/projects/kubernetes': ['deployment.yaml'],
    '/home/guest/projects/terraform': ['main.tf'],
    '/home/guest/scripts': ['backup.sh'],
    '/tmp': []
  };
  const fileContent: Record<string, string> = {
    '/home/guest/README.md': '# Welcome to DMLabs\nThis is a simulated Linux environment.\nTry: pwd, ls, cd projects, cat hello.sh, tree, whoami.',
    '/home/guest/notes.txt': 'Learn by doing. Experiment safely. No real system is connected.',
    '/home/guest/projects/hello.sh': '#!/bin/sh\necho "Hello from DMLabs!"',
    '/home/guest/projects/kubernetes/deployment.yaml': 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: demo-web\nspec:\n  replicas: 2',
    '/home/guest/projects/terraform/main.tf': 'terraform {\n  required_version = ">= 1.5.0"\n}\n# Example only — not executed',
    '/home/guest/scripts/backup.sh': '#!/bin/sh\n# Example backup script — not executable in this demo'
  };
  const getPath = (arg: string): string => {
    let path = arg.startsWith('/') ? arg : arg.startsWith('~') ? '/home/guest' + arg.slice(1) : cwd + '/' + arg;
    const chunks: string[] = [];
    for (const chunk of path.split('/')) { if (!chunk || chunk === '.') continue; if (chunk === '..') chunks.pop(); else chunks.push(chunk); }
    return '/' + chunks.join('/');
  };
  function ls(path: string, detailed = false): string {
    const entries = directoryChildren[path];
    if (!entries) return `ls: cannot access '${path}': No such directory`;
    return entries.map(name => detailed ? `${directoryChildren[path === '/' ? '/' + name : path + '/' + name] ? 'drwxr-xr-x' : '-rw-r--r--'}  1 guest guest  ${name}` : name).join('\n') || '(empty directory)';
  }
  const initial = () => { cwd = '/home/guest'; };
  return {
    prompt: () => `guest@dmlabs:${cwd === '/home/guest' ? '~' : cwd.startsWith('/home/guest/') ? '~' + cwd.slice('/home/guest'.length) : cwd}$`,
    reset: initial,
    run(raw) {
      const args = raw.trim().split(/\s+/);
      const cmd = args[0];
      switch(cmd) {
        case 'help': return 'Available commands:\n  help, pwd, ls [-la] [path], cd [path], cat <file>, tree\n  whoami, hostname, uname [-a], id, date, clear, history\nTip: use the quick commands or ↑ / ↓ for history.';
        case 'pwd': return cwd;
        case 'whoami': return 'guest';
        case 'hostname': return 'dmlabs-sandbox';
        case 'id': return 'uid=1000(guest) gid=1000(guest) groups=1000(guest) [SIMULATED]';
        case 'uname': return args[1] === '-a' ? 'Linux dmlabs-sandbox 6.8.0-demo x86_64 GNU/Linux [SIMULATED]' : 'Linux';
        case 'date': return new Date().toUTCString() + ' (browser clock)';
        case 'ls': {
          const flags = args.filter(a => a.startsWith('-')).join('');
          const target = args.slice(1).find(a => !a.startsWith('-'));
          return ls(getPath(target || '.'), flags.includes('l'));
        }
        case 'cd': {
          const target = getPath(args[1] || '~');
          if (!(target in directoryChildren)) return `bash: cd: ${args[1]}: No such directory`;
          cwd = target; return '';
        }
        case 'cat': {
          if (!args[1]) return 'cat: missing file operand';
          const path = getPath(args[1]);
          return fileContent[path] ?? `cat: ${args[1]}: No such file`;
        }
        case 'tree': {
          const base = getPath(args[1] || '.');
          if (!(base in directoryChildren)) return `tree: ${args[1]}: Not found`;
          const out = [base];
          const visit = (dir: string, prefix: string, depth: number) => {
            if (depth > 4) return;
            const entries = directoryChildren[dir] || [];
            entries.forEach((name,i) => {
              const last = i === entries.length - 1;
              out.push(prefix + (last ? '└── ' : '├── ') + name);
              const path = dir === '/' ? '/' + name : dir + '/' + name;
              if (directoryChildren[path]) visit(path, prefix + (last ? '    ' : '│   '), depth + 1);
            });
          };
          visit(base, '', 0);
          return out.join('\n');
        }
        default: return `${cmd}: command not included in this simulation. Type 'help' for supported commands.`;
      }
    }
  };
}
function terraformSimulator(): Simulator {
  let initialized = false;
  let planned = false;
  let applied = false;
  return {
    prompt: () => 'terraform@dmlabs:~$',
    reset: () => { initialized = false; planned = false; applied = false; },
    run(raw) {
      const command = raw.trim().replace(/\s+/g, ' ');
      switch(command) {
        case 'help': return 'Guided example workflow:\n  terraform -version\n  terraform init\n  terraform fmt\n  terraform validate\n  terraform plan\n  terraform apply\n  terraform show\n  terraform state list\n  terraform output\n  terraform destroy\n  cat main.tf\nAll responses are simulated. No real provider is used.';
        case 'ls': return 'main.tf  variables.tf  outputs.tf  README.md';
        case 'cat main.tf': return 'terraform {\n  required_version = ">= 1.5.0"\n}\n\nresource "local_file" "example" {\n  content  = "Hello from DMLabs!"\n  filename = "./demo.txt"\n}\n# Illustrative config; no Terraform is executed.';
        case 'terraform -version': case 'terraform version': return 'Terraform v1.x (simulated CLI)\non linux_amd64\nDMLabs interactive demo — not an installed Terraform binary.';
        case 'terraform init': initialized = true; planned = false; return 'Initializing the backend...\nInitializing provider plugins...\n- Finding hashicorp/local provider versions... [SIMULATED]\n\nTerraform has been successfully initialized!\n\n[SIMULATION ONLY — no packages downloaded]';
        case 'terraform fmt': return 'main.tf\n[SIMULATED FORMAT — no files changed]';
        case 'terraform validate': return initialized ? 'Success! The configuration is valid.\n[SIMULATED VALIDATION]' : 'Error: Backend initialization required. Run terraform init first.';
        case 'terraform plan':
          if (!initialized) return 'Error: Backend initialization required. Run terraform init first.';
          planned = true;
          return applied ? 'No changes. Your infrastructure matches the configuration.\n[SIMULATED PLAN]' : 'Terraform will perform the following actions:\n\n  + resource "local_file" "example" {\n      + filename = "./demo.txt"\n      + content  = "Hello from DMLabs!"\n    }\n\nPlan: 1 to add, 0 to change, 0 to destroy.\n[SIMULATED PLAN — no infrastructure touched]';
        case 'terraform apply':
        case 'terraform apply -auto-approve':
          if (!initialized) return 'Error: Backend initialization required. Run terraform init first.';
          if (!planned) return 'For this tutorial, run terraform plan before terraform apply.';
          applied = true; planned = false;
          return 'local_file.example: Creating... [SIMULATED]\nlocal_file.example: Creation complete!\n\nApply complete! Resources: 1 added, 0 changed, 0 destroyed.\n\n[SIMULATED — NO RESOURCE OR FILE WAS ACTUALLY CREATED]';
        case 'terraform show': return applied ? '# local_file.example\nfilename = "./demo.txt"\ncontent  = "Hello from DMLabs!"\n[SIMULATED STATE]' : 'No state available. Try terraform plan and terraform apply.';
        case 'terraform state list': return applied ? 'local_file.example\n[SIMULATED STATE]' : '(no resources in simulated state)';
        case 'terraform output': return applied ? 'message = "Hello from DMLabs!"\n[SIMULATED OUTPUT]' : 'Warning: No outputs found.';
        case 'terraform destroy':
        case 'terraform destroy -auto-approve':
          if (!initialized) return 'Error: Backend initialization required. Run terraform init first.';
          if (!applied) return 'No changes. No objects need to be destroyed.\n[SIMULATED]';
          applied = false; planned = false;
          return 'local_file.example: Destroying... [SIMULATED]\nDestroy complete! Resources: 1 destroyed.\n[SIMULATED — NO REAL RESOURCE WAS DESTROYED]';
        default: return `Unsupported command in this guided simulation: ${command}\nType 'help' to see available commands.`;
      }
    }
  };
}
function setup(root: HTMLElement) {
  const mode = root.dataset.mode as Mode;
  const sim = mode === 'terraform' ? terraformSimulator() : linuxSimulator();
  const output = root.querySelector<HTMLElement>('[data-output]');
  const form = root.querySelector<HTMLFormElement>('[data-form]');
  const input = root.querySelector<HTMLInputElement>('[data-input]');
  const prompt = root.querySelector<HTMLElement>('[data-prompt]');
  const counter = root.querySelector<HTMLElement>('[data-line-count]');
  if (!output || !form || !input || !prompt || !counter) return;
  const history: string[] = [];
  let historyIndex = 0;
  let entries = 0;
  const print = (message: string, className: string) => {
    const item = document.createElement('div');
    item.className = 'sim-line ' + className;
    item.textContent = message;
    output.appendChild(item);
    output.scrollTop = output.scrollHeight;
  };
  const setPrompt = () => { prompt.textContent = sim.prompt(); };
  const reset = () => {
    sim.reset(); history.length = 0; historyIndex = 0; entries = 0;
    output.replaceChildren();
    print(`DMLabs ${mode === 'linux' ? 'Linux' : 'Terraform'} interactive playground`, 'sim-intro');
    print('SAFE SIMULATION — no server, cloud provider, or shell access.', 'sim-disclaimer');
    print('Type help to see available commands, or choose a shortcut on the left.', 'sim-helper');
    setPrompt(); counter.textContent = '0'; input.value = ''; input.focus();
  };
  const run = (command: string) => {
    const raw = command.trim().slice(0,180);
    if (!raw) return;
    if (raw === 'clear' || raw === 'reset') { reset(); return; }
    if (raw === 'history') {
      print(sim.prompt() + ' history', 'sim-typed');
      print(history.map((item,i) => `${String(i+1).padStart(3,' ')}  ${item}`).join('\n') || '(no commands yet)', 'sim-response');
    } else {
      print(sim.prompt() + ' ' + raw, 'sim-typed');
      const response = sim.run(raw);
      if (response) print(response, 'sim-response');
    }
    history.push(raw); historyIndex = history.length;
    entries++; counter.textContent = String(entries);
    setPrompt(); input.value = ''; input.focus();
  };
  form.addEventListener('submit', (event) => { event.preventDefault(); run(input.value); });
  root.querySelectorAll<HTMLButtonElement>('[data-command]').forEach(button => button.addEventListener('click', () => run(button.dataset.command || '')));
  root.querySelector<HTMLButtonElement>('[data-reset]')?.addEventListener('click', reset);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowUp' && history.length) { event.preventDefault(); historyIndex = Math.max(0,historyIndex-1); input.value = history[historyIndex]; }
    if (event.key === 'ArrowDown' && history.length) { event.preventDefault(); historyIndex = Math.min(history.length,historyIndex+1); input.value = history[historyIndex] || ''; }
    if (event.key === 'l' && event.ctrlKey) { event.preventDefault(); reset(); }
  });
  reset();
}
document.querySelectorAll<HTMLElement>('[data-terminal]').forEach(setup);
