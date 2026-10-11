const fs = require('fs');

const filePath = 'C:\\Users\\geral\\Desktop\\Projetos\\CLIENTES\\Multigranno\\FocusEshop.Ui\\src\\pages\\Tabela.tsx';
const content = fs.readFileSync(filePath, 'utf8');

const startMarker = "{/* Ida e volta: s";
const startIdx = content.indexOf(startMarker);
if (startIdx === -1) {
    console.error("Start marker not found");
    process.exit(1);
}

// Find the end of the block by matching braces
const conditionStart = content.indexOf("{tipoEntrega === 'Entrega' && config.freteAtivo && config.freteIdaEVoltaAtivo && (", content.indexOf("{/* Ida e volta: s"));
if (conditionStart === -1) {
    console.error("Condition not found");
    process.exit(1);
}

let braceCount = 0;
let inJsx = false;
let endIdx = -1;
for (let i = conditionStart; i < content.length; i++) {
    const ch = content[i];
    const next = content[i+1];
    
    if (ch === '{' && !inJsx) braceCount++;
    else if (ch === '}' && !inJsx) braceCount--;
    else if (ch === '<' && next !== '/' && next !== '*') inJsx = true;
    else if (ch === '>' && inJsx) inJsx = false;
    
    if (braceCount === 0 && i > content.indexOf("{tipoEntrega === 'Entrega' && config.freteAtivo && config.freteIdaEVoltaAtivo && (", content.indexOf("{/* Ida e volta: s"))) {
        endIdx = i + 1;
        break;
    }
}

if (endIdx === -1) {
    console.error("Could not find matching brace");
    process.exit(1);
}

const startMarker = "{/* Ida e volta: s";
const startIdx = content.indexOf(startMarker);
if (startIdx === -1) {
    console.error("Start marker not found");
    process.exit(1);
}

const oldBlock = content.substring(content.indexOf("{/* Ida e volta: s"), endIdx);
console.log("Replacing block length:", oldBlock.length);

const newBlock = `{/* Ida e volta: decidido pela config da loja (freteIdaEVoltaAtivo), não pelo cliente. */}
                    {tipoEntrega === 'Entrega' && config.freteAtivo && config.freteIdaEVoltaAtivo && (
                      <p className="text-xs text-ecom-muted mt-2">
                        Esta loja oferece frete ida e volta (entrega + coleta/retorno).
                        O frete será cobrado em dobro (ida + volta).
                      </p>
                    )}`;

const newContent = content.substring(0, content.indexOf("{/* Ida e volta: s")) + newBlock + content.substring(content.indexOf("{/* Ida e volta: s") + oldBlock.length);

fs.writeFileSync('C:\\Users\\geral\\Desktop\\Projetos\\CLIENTES\\Multigranno\\FocusEshop.Ui\\src\\pages\\Tabela.tsx', newContent, 'utf8');
console.log("Done");