// App.js (MAKSİMUM LOGLAMA VERSİYONU)

import React, { useState, useEffect, useRef } from 'react';
import AceEditor from 'react-ace';
import io from 'socket.io-client';
import RFB from '@novnc/novnc/core/rfb';

import 'ace-builds/src-noconflict/mode-python';
import 'ace-builds/src-noconflict/theme-monokai';
import './App.css';

console.log('[App.js] Modül seviyesinde socket nesnesi oluşturuluyor...');
const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || 'http://localhost:5000';
console.log(`[App.js] Backend adresi olarak kullanılacak: ${SOCKET_URL}`);

const socket = io(SOCKET_URL, {
  transports: ['websocket'],
  autoConnect: false,
});

function App() {
  console.log('[App.js] App component render ediliyor...');
  const defaultCode = `import tkinter as tk
from tkinter import messagebox
import time
print("--- Python Script Başladı ---", flush=True)
window = tk.Tk()
window.title("LOG TEST")
window.geometry("400x300")
def handle_click():
    print(f"--- Butona tıklandı! Zaman: {time.time()} ---", flush=True)
    messagebox.showinfo("Bilgi", "Butona tıklandı!")
    print("--- Mesaj kutusu kapatıldı. ---", flush=True)
label = tk.Label(window, text="Lütfen butona birkaç kez tıklayın.")
label.pack(pady=20)
button = tk.Button(window, text="LOG TESTİ İÇİN TIKLA", command=handle_click)
button.pack(pady=10)
print("--- mainloop başlatılıyor... ---", flush=True)
window.mainloop()
print("--- mainloop bitti, pencere kapatıldı. ---", flush=True)
`;

  const [code, setCode] = useState(defaultCode);
  const [terminalOutput, setTerminalOutput] = useState('');
  const [runMode, setRunMode] = useState('cli');
  const [stdinValue, setStdinValue] = useState('');
  const [isConnected, setIsConnected] = useState(socket.connected);

  const rfbRef = useRef(null);
  const vncScreenRef = useRef(null);
  const terminalEndRef = useRef(null);

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [terminalOutput]);
  
  useEffect(() => {
    console.log('[App.js] Ana useEffect çalışıyor. Listenerlar eklenecek...');
    
    const onConnect = () => {
      console.log(`%c[Socket] BAĞLANDI! ID: ${socket.id}`, 'color: green; font-weight: bold;');
      setIsConnected(true);
      setTerminalOutput('Backend sunucusuna başarıyla bağlanıldı.\n');
    };
    const onDisconnect = (reason) => {
      console.warn(`%c[Socket] BAĞLANTI KOPTU! Sebep: ${reason}`, 'color: orange; font-weight: bold;');
      setIsConnected(false);
      setTerminalOutput(prev => prev + '\n--- BAĞLANTI KOPTU ---\n');
    };
    const onOutput = (data) => {
      console.log('[Socket] "output" alındı:', data);
      setTerminalOutput(prev => prev + data.data);
    };
    const onProcessExit = (data) => {
      console.log('[Socket] "process_exit" alındı:', data);
      setTerminalOutput(prev => prev + `\n<CIKIS KODU>: ${data.code}\n`);
    };
    const onRunMode = (data) => {
        console.log('[Socket] "run_mode" alındı:', data);
        setRunMode(data.mode);
        if (data.mode === 'gui' && vncScreenRef.current) {
            vncScreenRef.current.innerHTML = '';
        }
    };
    const onError = (data) => {
      console.error('[Socket] "error" alındı:', data);
      setTerminalOutput(prev => prev + `\n<HATA>: ${data.data}\n`);
    };
    const onVncReady = (data) => {
        console.log('%c[Socket] "vnc_ready" alındı:', 'color: cyan;', data);
        if (rfbRef.current) rfbRef.current.disconnect();
        setTimeout(() => {
            if (vncScreenRef.current) {
                console.log('[VNC] Yeni RFB nesnesi oluşturuluyor. URL:', data.url);
                const newRfb = new RFB(vncScreenRef.current, data.url, { credentials: { password: '' } });
                newRfb.scaleViewport = true;
                rfbRef.current = newRfb;
            } else {
                console.error('[VNC] RFB oluşturulamadı, vncScreenRef.current mevcut değil.');
            }
        }, 500);
    };

    console.log('[App.js] Socket event listenerları ekleniyor...');
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('output', onOutput);
    socket.on('process_exit', onProcessExit);
    socket.on('run_mode', onRunMode);
    socket.on('error', onError);
    socket.on('vnc_ready', onVncReady);

    if (!socket.connected) {
        console.log('[App.js] Socket bağlı değil, socket.connect() çağrılıyor...');
        socket.connect();
    } else {
        console.log('[App.js] Socket zaten bağlı, yeniden bağlanılmıyor.');
    }

    return () => {
      console.warn('[App.js] useEffect cleanup çalışıyor. Listenerlar kaldırılıyor.');
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('output', onOutput);
      socket.off('process_exit', onProcessExit);
      socket.off('run_mode', onRunMode);
      socket.off('error', onError);
      socket.off('vnc_ready', onVncReady);
    };
  }, []);

  const handleRunCode = () => {
    console.log(`%c[Button] KODU ÇALIŞTIR tıklandı. Bağlantı durumu: ${socket.connected}`, 'color: blue; font-weight: bold;');
    if (!socket.connected) {
      setTerminalOutput('Backend ile bağlantı yok. Lütfen bekleyin veya sayfayı yenileyin.\n');
      return;
    }
    setTerminalOutput('Kod çalıştırılıyor...\n');
    if (rfbRef.current) {
      console.log('[VNC] Mevcut RFB bağlantısı kesiliyor.');
      rfbRef.current.disconnect();
      rfbRef.current = null;
    }
    if (vncScreenRef.current) {
        vncScreenRef.current.innerHTML = '';
    }
    console.log('[Socket] "run_code" gönderiliyor...');
    socket.emit('run_code', { code });
  };

  return (
    <div className="App">
      <h1>Python GUI Web Editörü (Docker Üzerinde)</h1>
      <div className="main-container">
        <div className="editor-panel">
          <AceEditor
            mode="python" theme="monokai" onChange={setCode}
            value={code} width="100%" height="100%" fontSize={16}
            setOptions={{
              enableBasicAutocompletion: true,
              enableLiveAutocompletion: true,
              enableSnippets: true
            }}
          />
        </div>
        <div className="output-panel">
          {runMode === 'gui' && ( <div className="vnc-screen" ref={vncScreenRef} /> )}
          <div className="terminal"><pre>{terminalOutput}</pre><div ref={terminalEndRef} /></div>
          {runMode === 'cli' && (
            <div className="stdin-box" style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <input
                type="text" value={stdinValue} onChange={(e) => setStdinValue(e.target.value)}
                placeholder="stdin için metin yazın ve Enter'a basın" style={{ flex: 1 }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && socket.connected) {
                    socket.emit('stdin', { data: stdinValue, append_newline: true });
                    setTerminalOutput(prev => prev + stdinValue + '\n');
                    setStdinValue('');
                  }
                }}
              />
              <button
                onClick={() => {
                  if (socket.connected) {
                    socket.emit('stdin', { data: stdinValue, append_newline: true });
                    setTerminalOutput(prev => prev + stdinValue + '\n');
                    setStdinValue('');
                  }
                }}
              >Gönder</button>
            </div>
          )}
        </div>
      </div>
      <button onClick={handleRunCode} className="run-button" disabled={!isConnected}>
        {isConnected ? 'KODU ÇALIŞTIR' : 'BAĞLANIYOR...'}
      </button>
    </div>
  );
}

export default App;