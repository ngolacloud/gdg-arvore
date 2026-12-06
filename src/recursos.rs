//! Quanto CPU e memória o processo gasta, e o tecto que o cgroup lhe impõe.
//!
//! Os valores são CUMULATIVOS (segundos de CPU desde o arranque, segundos de
//! throttling): quem os recebe calcula a taxa pela diferença entre dois relatos,
//! e um relato perdido não estraga a conta.
//!
//! - CPU do processo: `/proc/self/stat` (utime + stime) — certo dentro e fora de
//!   um contentor.
//! - Tecto e throttling: o cgroup v2 do processo (`/proc/self/cgroup` →
//!   `cpu.max`, `cpu.stat`). Dentro de um pod é o `resources.limits.cpu`.
//! - Memória: `VmRSS` de `/proc/self/status`.
//!
//! O parse está separado da leitura, para os testes passarem texto.

use serde::{Deserialize, Serialize};

/// Uma amostra dos recursos do processo.
#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
pub struct Recursos {
    /// Segundos de CPU gastos desde o arranque (utilizador + sistema).
    pub cpu_s: f64,
    /// O tecto de CPU em núcleos (`cpu.max`), `None` sem tecto.
    pub limite_cores: Option<f64>,
    /// Segundos em que o cgroup esteve travado por exceder o tecto.
    pub throttled_s: f64,
    /// Memória residente em bytes.
    pub mem_bytes: u64,
}

/// Os tiques de relógio por segundo de `/proc/<pid>/stat` (USER_HZ — 100 em
/// todas as arquitecturas Linux correntes).
const USER_HZ: f64 = 100.0;

/// Lê a amostra actual. Um ficheiro que falte (macOS, cgroup v1) fica a zero ou
/// `None`, nunca falha.
#[must_use]
pub fn ler() -> Recursos {
    let ler = |p: &str| std::fs::read_to_string(p).ok();
    let cgroup = ler("/proc/self/cgroup")
        .and_then(|t| caminho_cgroup(&t))
        .map(|c| format!("/sys/fs/cgroup{}", c.trim_end_matches('/')));
    let (limite_cores, throttled_s) = match &cgroup {
        Some(dir) => {
            let limite = ler(&format!("{dir}/cpu.max")).and_then(|t| parse_cpu_max(&t));
            // Sem tecto o throttling do cgroup não diz nada deste processo (no
            // anfitrião o cgroup é a sessão inteira): só conta com tecto.
            let travado = if limite.is_some() {
                ler(&format!("{dir}/cpu.stat")).map_or(0.0, |t| parse_throttled_s(&t))
            } else {
                0.0
            };
            (limite, travado)
        }
        None => (None, 0.0),
    };
    Recursos {
        cpu_s: ler("/proc/self/stat").map_or(0.0, |t| parse_cpu_s(&t)),
        limite_cores,
        throttled_s,
        mem_bytes: ler("/proc/self/status").map_or(0, |t| parse_rss(&t)),
    }
}

/// O caminho do cgroup v2 em `/proc/self/cgroup` (a linha `0::<caminho>`).
#[must_use]
pub fn caminho_cgroup(texto: &str) -> Option<String> {
    texto
        .lines()
        .find_map(|l| l.strip_prefix("0::"))
        .map(str::to_owned)
}

/// `utime + stime` de `/proc/self/stat`, em segundos. O nome do comando (2.º
/// campo) vai entre parênteses e pode ter espaços: conta-se a partir do último `)`.
#[must_use]
pub fn parse_cpu_s(stat: &str) -> f64 {
    let Some(depois) = stat.rfind(')').map(|i| &stat[i + 1..]) else {
        return 0.0;
    };
    // Depois do `)`: o campo 3 (estado) é o índice 0, logo utime (14) é o 11 e
    // stime (15) o 12.
    let campos: Vec<&str> = depois.split_whitespace().collect();
    let tique = |i: usize| {
        campos
            .get(i)
            .and_then(|v| v.parse::<f64>().ok())
            .unwrap_or(0.0)
    };
    (tique(11) + tique(12)) / USER_HZ
}

/// O tecto em núcleos de `cpu.max` (`"25000 100000"` → 0.25; `"max 100000"` →
/// sem tecto).
#[must_use]
pub fn parse_cpu_max(texto: &str) -> Option<f64> {
    let mut partes = texto.split_whitespace();
    let quota = partes.next()?.parse::<f64>().ok()?;
    let periodo = partes.next()?.parse::<f64>().ok()?;
    (periodo > 0.0).then(|| quota / periodo)
}

/// `throttled_usec` de `cpu.stat`, em segundos.
#[must_use]
pub fn parse_throttled_s(texto: &str) -> f64 {
    texto
        .lines()
        .find_map(|l| l.strip_prefix("throttled_usec "))
        .and_then(|v| v.trim().parse::<f64>().ok())
        .map_or(0.0, |us| us / 1e6)
}

/// `VmRSS` de `/proc/self/status`, em bytes.
#[must_use]
pub fn parse_rss(texto: &str) -> u64 {
    texto
        .lines()
        .find_map(|l| l.strip_prefix("VmRSS:"))
        .and_then(|v| v.split_whitespace().next()?.parse::<u64>().ok())
        .map_or(0, |kb| kb * 1024)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stat_com_espacos_no_nome() {
        // pid (comm) estado ppid pgrp session tty tpgid flags minflt cminflt
        // majflt cmajflt utime stime ...
        let stat = "42 (gdg arvore (x)) S 1 42 42 0 -1 4194560 100 0 0 0 250 50 0 0 20 0";
        assert!((parse_cpu_s(stat) - 3.0).abs() < 1e-9);
    }

    #[test]
    fn cpu_max() {
        assert_eq!(parse_cpu_max("25000 100000\n"), Some(0.25));
        assert_eq!(parse_cpu_max("200000 100000"), Some(2.0));
        assert_eq!(parse_cpu_max("max 100000"), None);
        assert_eq!(parse_cpu_max(""), None);
    }

    #[test]
    fn throttled_e_rss() {
        let stat = "usage_usec 9000000\nnr_periods 10\nnr_throttled 4\nthrottled_usec 1500000\n";
        assert!((parse_throttled_s(stat) - 1.5).abs() < 1e-9);
        assert_eq!(parse_rss("Name:\tx\nVmRSS:\t   2048 kB\n"), 2 * 1024 * 1024);
    }

    #[test]
    fn caminho_v2() {
        assert_eq!(caminho_cgroup("0::/\n").as_deref(), Some("/"));
        assert_eq!(
            caminho_cgroup("12:cpu:/x\n0::/user.slice/a.scope\n").as_deref(),
            Some("/user.slice/a.scope")
        );
        assert_eq!(caminho_cgroup("4:cpu:/x\n"), None);
    }

    #[test]
    fn ler_nao_rebenta_nesta_maquina() {
        let r = ler();
        assert!(r.cpu_s >= 0.0);
    }
}
