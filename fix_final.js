const fs = require('fs');

const filePath = 'C:\\Users\\geral\\Desktop\\Projetos\\CLIENTES\\Multigranno\\FocusEshop.Ui\\src\\pages\\Tabela.tsx';
const content = fs.readFileSync(filePath, 'utf8');

// Find the exact block to replace
const searchStart = '{tipoEntrega === \'Entrega\' && config.freteAtivo && config.freteIdaEVoltaAtivo && (';
const conditionIdx = content.indexOf(searchStart);
if (conditionStart === -1) {
    console.error("Condition not found");
    process.exit(1);
}

// Find the opening <div> after the condition
const divIdx = content.indexOf('<div>', conditionStart);
if (divStart === -1) {
    console.error("div not found");
    process.exit(1);
}

// Find matching closing brace
let braceCount = 0;
let inJsx = false;
let endIdx = -1;
for (let i = divStart; i < content.length; i++) {
    const ch = content[i];
    const next = content[i+1];
    
    if (content[i] === '{' && !inJsx) braceCount++;
    else if (content[i] === '}' && !inJsx) braceCount--;
    else if (content[i] === '<' && content[i+1] !== '/' && content[i+1] !== '*') inJsx = true;
    else if (content[i] === '>' && inJsx) inJsx = false;
    
    if (braceCount === 0 && i > divStart) {
        endIdx = i + 1;
        break;
    }
}

if (endIdx === -1) {
    console.error("Could not find end");
    process.exit(1);
}

const oldBlock = content.substring(divStart, endIdx + 1);
console.log("Replacing block length:", oldBlock.length);

const newBlock = `<p className="text-xs text-ecom-muted mt-2">
                        Esta loja oferece frete ida e volta (entrega + coleta/retorno).
                        O frete será cobrado em dobro (ida + volta).
                      </p>`;

const newContent = content.substring(0, divStart) + newBlock + content.substring(divStart + oldBlock.length);

require('fs').writeFileSync('C:\\Users\\geral\\Desktop\\Projetos\\CLIENTES\\Multigranno\\FocusEshop.Ui\\src\\pages\\Tabela.tsx', newContent, 'utf8');
console.log("Done");