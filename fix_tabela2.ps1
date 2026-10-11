$bytes = [System.IO.File]::ReadAllBytes("C:\Users\geral\Desktop\Projetos\CLIENTES\Multigranno\FocusEshop.Ui\src\pages\Tabela.tsx")
$text = [System.Text.Encoding]::UTF8.GetString($bytes)

$start = $text.IndexOf("{/* Ida e volta: s")
if ($start -ge 0) {
    $endIdx = $text.IndexOf("})}", $start)
    if ($endIdx -ge 0) {
        $endIdx += 3
        $oldLength = $endIdx - $start
        Write-Output "Replacing $oldLength chars at index $start"

        $newBlock = @"
{/* Ida e volta: decidido pela config da loja (freteIdaEVoltaAtivo), não pelo cliente. */}
                    {tipoEntrega === 'Entrega' && config.freteAtivo && config.freteIdaEVoltaAtivo && (
                      <p className="text-xs text-ecom-muted mt-2">
                        Esta loja oferece frete ida e volta (entrega + coleta/retorno).
                        O frete será cobrado em dobro (ida + volta).
                      </p>
                    )}
"@

        $newText = $text.Substring(0, $start) + $newBlock + $text.Substring($start + 6333)
        [System.IO.File]::WriteAllText("C:\Users\geral\Desktop\Projetos\CLIENTES\Multigranno\FocusEshop.Ui\src\pages\Tabela.tsx", $newText)
        Write-Output "Done"
    }
}