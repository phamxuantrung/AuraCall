#!/usr/bin/env bash
# One isolated test instance. No dialplan, inbound endpoints or public port forwarding.
set -euo pipefail
envfile="$(dirname "$0")/../.env.local"
setting(){ sed -n "s/^$1=//p" "$envfile" | tr -d '\r'; }
ext=$(setting PBX_EXTENSION)
host=$(setting PBX_HOST)
line=$(setting PBX_NUMBER)
[[ "$ext" =~ ^[0-9]+$ && "$host" =~ ^[a-zA-Z0-9.-]+$ && "$line" =~ ^[+][0-9]+$ ]] || { echo ConfigError; exit 2; }
mode=$1
export LC_ALL=C.UTF-8
crm=no
if [[ "$mode" == validate && "${2:-}" == crm ]]; then
  crm=yes
  customer="Khách thử"
  ref=0123456789abcdef0123456789abcdef
fi
if [[ "$mode" == crm ]]; then
  crm=yes
  mode=bridge
  IFS= read -r ref
  IFS= read -r customer
  [[ "$ref" =~ ^[a-f0-9]{32}$ && "$customer" =~ ^[[:alnum:][:space:]-]+$ && ${#customer} -le 80 ]] || exit 2
fi
duration=60
if [[ "$mode" == validate && -n "${3:-}" ]]; then duration=$3; fi
bridge=no
if [[ "$mode" == bridge || "$mode" == validate ]]; then
  bridge=$mode
  mode=local
  if [[ "$bridge" == bridge ]]; then
    mode=register
    IFS= read -r destination
    IFS= read -r duration
    [[ "$destination" =~ ^0[35789][0-9]{8}$ ]] || exit 2
    exec 9>/run/auracall-bridge.lock
    flock -n 9 || exit 3
  fi
fi
[[ "$duration" =~ ^[1-9][0-9]{1,2}$ ]] && ((duration >= 30 && duration <= 300)) || exit 2
[[ "$mode" == local || "$mode" == register ]] || exit 2
[[ $EUID == 0 ]] || { echo "Run with sudo"; exit 1; }
if ! command -v asterisk >/dev/null; then
  apt-get update
  # Only on the new dedicated Ubuntu distro. Suppress service startup at install.
  if [[ -e /usr/sbin/policy-rc.d ]]; then echo 'Existing service policy: install Asterisk manually first.'; exit 1; fi
  trap 'rm -f /usr/sbin/policy-rc.d' EXIT
  printf '#!/bin/sh\nexit 101\n' >/usr/sbin/policy-rc.d
  chmod 755 /usr/sbin/policy-rc.d
  DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends asterisk ca-certificates
  if [[ -d /run/systemd/system ]]; then systemctl disable asterisk; fi
  rm -f /usr/sbin/policy-rc.d
  trap - EXIT
fi
umask 077
d=$(mktemp -d /dev/shm/auracall.XXXXXXXX)
cleanup(){
  if [[ $? -ne 0 && $mode == local ]]; then tail -15 "$d/log" || true; fi
  if [[ -n "$pid" ]]; then
    asterisk -C "$d/asterisk.conf" -rx 'core stop now' >/dev/null 2>&1 || kill "$pid" 2>/dev/null || true
    wait "$pid" || true
  fi
  [[ "$d" == /dev/shm/auracall.???????? ]] && rm -rf -- "$d"
}
pid=''
trap cleanup EXIT
cat > "$d/asterisk.conf" <<EOF
[directories]
astetcdir => $d
astmoddir => /usr/lib/x86_64-linux-gnu/asterisk/modules
astvarlibdir => /var/lib/asterisk
astdbdir => $d
astdatadir => /usr/share/asterisk
astkeydir => $d
astspooldir => $d
astrundir => $d
astlogdir => $d
astagidir => $d
[options]
runuser = asterisk
rungroup = asterisk
EOF
cat > "$d/modules.conf" <<'EOF'
[modules]
autoload=yes
; Route the two legs through the timed audio mixer.
noload=bridge_native_rtp.so
noload=chan_sip.so
noload=chan_iax2.so
noload=chan_skinny.so
noload=chan_mgcp.so
noload=res_hep.so
noload=res_http_websocket.so
noload=chan_unistim.so
EOF
printf '[general]\nenabled=no\n' > "$d/manager.conf"
cp "$d/manager.conf" "$d/http.conf"
printf '[general]\nstatic=yes\n[default]\n' > "$d/extensions.conf"
printf '[system]\ntype=system\n' > "$d/pjsip.conf"
  cat >> "$d/pjsip.conf" <<EOF
[callio-tls]
type=transport
protocol=tls
bind=0.0.0.0:15061
verify_server=yes
allow_wildcard_certs=yes
ca_list_file=/etc/ssl/certs/ca-certificates.crt
method=tlsv1_2
EOF
if [[ "$mode" == register ]]; then
  while true; do
    pass=''
    IFS= read -rs -p 'Mat khau nhanh Callio (go truc tiep, roi Enter): ' pass || exit 1
    echo
    if [[ "$bridge" == bridge && ! "$pass" =~ ^[a-zA-Z0-9_@.!%+=-]+$ ]]; then echo InvalidInput; exit 1; fi
    if [[ -z "$pass" ]]; then
      echo 'Chua nhan duoc ky tu nao. Hay nhap lai.' >&2
    elif [[ "$pass" =~ [[:space:][:cntrl:]] ]]; then
      echo 'Co khoang trang hoac ky tu dieu khien. Hay go tay, khong dung Ctrl+V.' >&2
    elif [[ "$pass" =~ ^[a-zA-Z0-9_@.!%+=-]+$ ]]; then
      break
    else
      echo 'Co ky tu chua duoc ho tro. Kiem tra bo go EN hoac nhan Ctrl+C de dung.' >&2
    fi
  done
  echo Connecting
  cat >> "$d/pjsip.conf" <<EOF
[callio-auth]
type=auth
username=$ext
EOF
  if [[ "$pass" == ha1=* ]]; then
    [[ "$pass" =~ ^ha1=[a-f0-9]{32}$ ]] || exit 2
    printf 'auth_type=md5\nrealm=%s\nmd5_cred=%s\n' "$host" "$(printf '%s' "$pass" | cut -c5-)" >> "$d/pjsip.conf"
  else
    cat >> "$d/pjsip.conf" <<EOF
auth_type=userpass
password=$pass
EOF
  fi
  cat >> "$d/pjsip.conf" <<EOF
[callio-check]
type=registration
transport=callio-tls
outbound_auth=callio-auth
server_uri=sip:$host:5061\;transport=tls
client_uri=sip:$ext@$host
contact_user=$ext
expiration=120
retry_interval=0
forbidden_retry_interval=0
max_random_initial_delay=0
EOF
  unset pass
fi
if [[ "$bridge" != no ]]; then
  key=$(cat /root/auracall-inbound.key)
  [[ "$key" =~ ^[0-9a-f]{48}$ ]] || exit 2
  if [[ "$bridge" == validate ]]; then
    printf '[callio-auth]\ntype=auth\nauth_type=md5\nusername=test\nrealm=%s\nmd5_cred=00000000000000000000000000000000\n' "$host" >> "$d/pjsip.conf"
  fi
  cat >>"$d/pjsip.conf" <<EOF
[common](!)
type=endpoint
context=default
transport=callio-tls
direct_media=no
rtp_keepalive=1
rtp_symmetric=yes
force_rport=yes
rewrite_contact=yes
disallow=all
allow=ulaw,alaw
allow_transfer=no
[callio-out](common)
from_user=$ext
from_domain=$host
outbound_auth=callio-auth
[an-auth]
type=auth
auth_type=userpass
username=auracallpbx
password=$key
[an-agent](common)
outbound_auth=an-auth
from_user=$line
media_encryption=sdes
EOF
  unset key
  sed 's/\r$//' "$(dirname "$0")/tone.py" > "$d/tone.py"
  chmod 700 "$d/tone.py"
  cat >"$d/confbridge.conf" <<'EOF'
[general]
[aura_mix]
type=bridge
internal_sample_rate=8000
mixing_interval=20
max_members=2
record_conference=no
[aura_leg]
type=user
quiet=yes
marked=yes
end_marked_any=yes
music_on_hold_when_empty=no
jitterbuffer=no
denoise=no
dsp_drop_silence=no
[aura_caller]
type=user
quiet=yes
marked=yes
end_marked_any=yes
music_on_hold_when_empty=no
jitterbuffer=no
denoise=no
dsp_drop_silence=no
EOF
  cat >>"$d/extensions.conf" <<'EOF'
[bridge-an]
exten => s,1,Set(TIMEOUT(absolute)=__SETUP_LIMIT__)
 same => n,Verbose(1,AURA_CALLIO_ANSWERED)
 same => n,Set(CHANNEL(hangup_handler_push)=media-report,s,1(Callio))
 same => n,PlayTones(!700/180)
 same => n,Set(__AURA_HINT=neutral)
 same => n,EAGI(tone.py)
 same => n,StopPlayTones()
 same => n,Dial(PJSIP/an-agent/sip:__LINE__@sip.rtc.elevenlabs.io:5061\;transport=tls,15,b(ai-headers^s^1)G(aura-audio^s^1))
 same => n,Verbose(1,AURA_RESULT=${DIALSTATUS})
 same => n,Hangup()
[aura-audio]
; Dial G sends caller to priority 1 and callee to priority 2.
exten => s,1,Goto(caller)
 same => n,Set(TIMEOUT(absolute)=__DURATION__)
 same => n,ConfBridge(801,aura_mix,aura_leg)
 same => n,Hangup()
 same => n(caller),Set(TIMEOUT(absolute)=__DURATION__)
 same => n,ConfBridge(801,aura_mix,aura_caller)
 same => n,Hangup()
[ai-headers]
exten => s,1,Set(CHANNEL(hangup_handler_push)=media-report,s,1(An))
 same => n,Set(PJSIP_HEADER(add,X-Customer-Name)=Minh)
 same => n,Set(PJSIP_HEADER(add,X-Note)=Test-tone-${AURA_HINT})
 same => n,Return()
[media-report]
exten => s,1,Verbose(1,AURA_RTP=${ARG1}:${CHANNEL(rtpqos,audio,local_count)}:${CHANNEL(rtpqos,audio,remote_count)}:${HANGUPCAUSE})
 same => n,Return()
EOF
fi
if [[ "$bridge" == validate ]]; then
  python3 -B "$(dirname "$0")/test_tone.py" "$d/probe.sln"
  cat >>"$d/extensions.conf" <<EOF
[tone-test]
exten => sustained,1,Answer()
 same => n,Wait(0.25)
 same => n,Playback($d/long)
 same => n,Hangup()
exten => monitor,1,Answer()
 same => n,MixMonitor($d/received.sln)
 same => n,Wait(36)
 same => n,StopMixMonitor()
 same => n,Hangup()
exten => sustained-test,1,Dial(Local/sustained@tone-test/n,3,G(aura-audio^s^1))
 same => n,Hangup()
exten => play,1,Answer()
 same => n,Wait(0.30)
 same => n,Playback($d/probe)
 same => n,Hangup()
exten => listen,1,Dial(Local/receive@tone-test/n,3,G(aura-audio^s^1))
 same => n,Hangup()
exten => reverse,1,Dial(Local/play@tone-test/n,3,G(aura-audio^s^1))
 same => n,Hangup()
exten => receive,1,Answer()
 same => n,Wait(0.15)
 same => n,EAGI(tone.py)
 same => n,Verbose(1,AURA_PROBE=\${AURA_HINT})
 same => n,Hangup()
EOF
fi
if [[ "$bridge" != no ]]; then
  if [[ "$crm" == yes ]]; then
    sed -i "s/X-Customer-Name)=Minh/X-Customer-Name)=$customer/;s/X-Note)=Test-tone-/X-Note)=CRM-$ref-tone-/" "$d/extensions.conf"
  fi
  sed -i "s/__LINE__/$line/g;s/__SETUP_LIMIT__/$((duration+20))/g;s/__DURATION__/$duration/g" "$d/extensions.conf"
fi
mkdir -p "$d/outgoing"
chown -R asterisk:asterisk "$d"
# Only persist numeric INVITE response codes and diagnostic markers, never SIP headers.
asterisk -C "$d/asterisk.conf" -f -vvv > >(mawk -W interactive '
  /SIP\/2\.0 [1-6][0-9][0-9] / {match($0,/SIP\/2\.0 [1-6][0-9][0-9] /); code=substr($0,RSTART+8,3); next}
  /^CSeq: [0-9]+ INVITE/ && code {print "INVITE-" code; code=""; fflush(); next}
  tolower($0) ~ /^reason: *q\.850/ && match(tolower($0),/cause *= *[0-9]+/) {
    cause=substr($0,RSTART,RLENGTH); sub(/.*= */,"",cause)
    if (cause+0>0 && cause+0<128) print "Q850-" (cause+0)
    fflush(); next
  }
  /^CSeq:/ {code=""}
  /AURA_(PROBE|RESULT|RTP|CALLIO_ANSWERED)|is ringing|certificate verification failed|TLS transport error|SSL_ERROR|connection refused|failed to authenticate|authentication failed|could not create an object|no objects found|received response/ {print; fflush()}
' >"$d/log") 2>&1 &
pid=$!
cli(){ asterisk -C "$d/asterisk.conf" -rx "$1"; }
originate_once(){
  printf 'Channel: %s\nWaitTime: 45\nMaxRetries: 0\nContext: %s\nExtension: %s\nPriority: 1\n' "$1" "$2" "$3" > "$d/start.call"
  chown asterisk:asterisk "$d/start.call"
  mv "$d/start.call" "$d/outgoing/start.call"
}
for i in {1..20}; do
  if cli 'core waitfullybooted' >/dev/null 2>&1; then break; fi
  sleep 1
done
cli 'core show version'
cli 'module show like res_pjsip_outbound_registration.so' | grep Running
cli 'pjsip show transport callio-tls' | grep -E 'allow_wildcard_certs +: Yes|verify_server +: Yes' | grep -q 'allow_wildcard_certs'
cli 'pjsip show transport callio-tls' | grep -E 'verify_server +: Yes'
if [[ "$bridge" != no ]]; then
  cli 'pjsip show endpoint an-agent' | grep 'Endpoint:  an-agent '
  cli 'pjsip show endpoint callio-out' | grep 'Endpoint:  callio-out '
  cli 'dialplan show bridge-an' | grep 'sip.rtc.elevenlabs.io:5061;transport=tls'
  [[ $(cli 'dialplan show aura-audio' | grep -Fc "TIMEOUT(absolute)=$duration)") -eq 2 ]]
  echo "BridgeDuration=$duration"
  cli 'module show like res_srtp.so' | grep Running
  cli 'dialplan show media-report' | grep AURA_RTP
  cli 'module show like app_playtones' | grep Running
  cli 'module show like func_jitterbuffer.so' | grep Running
  cli 'module show like res_agi.so' | grep Running
  cli 'module show like pbx_spool.so' | grep Running
  cli 'module show like bridge_softmix.so' | grep Running
  cli 'module show like app_confbridge.so' | grep Running
  if [[ "$bridge" == validate ]]; then
    if [[ "$crm" == yes ]]; then
      cli 'pjsip show auth callio-auth' | grep -qi 'auth_type.*md5'
      echo SavedLoginPassed
      cli 'dialplan show ai-headers' | grep -F "CRM-$ref-tone-" >/dev/null
      cli 'dialplan show ai-headers' | grep -F "$customer" >/dev/null
      echo CrmHeadersPassed
    fi
    cli 'module show like bridge_simple.so' | grep Running
    cli 'module show like res_timing_timerfd.so' | grep Running
    cli 'timing test 50'
    cli 'confbridge show profile bridge aura_mix' | sed -n '1,10p'
    originate_once 'Local/play@tone-test/n' tone-test listen
    sleep 3
    grep -F 'AURA_PROBE=anh' "$d/log"
    cli 'core show channels count' | grep '^0 active channels'
    before=$(grep -Fc 'AURA_PROBE=anh' "$d/log")
    originate_once 'Local/receive@tone-test/n' tone-test reverse
    sleep 3
    [[ $(grep -Fc 'AURA_PROBE=anh' "$d/log") -gt "$before" ]]
    echo ReverseAudioPassed
    cli 'core show channels count' | grep '^0 active channels'
    if [[ "${2:-}" == sustained ]]; then
      for i in {1..32}; do cat "$d/probe.sln"; done > "$d/long.sln"
      chown asterisk:asterisk "$d/long.sln"
      originate_once 'Local/monitor@tone-test/n' tone-test sustained-test
      sleep 39
      python3 - "$d/received.sln" <<'PY'
import array, sys
samples = array.array("h", open(sys.argv[1], "rb").read())
windows = [max(map(abs, samples[i:i+800])) for i in range(8000, min(len(samples), 35*8000), 800)]
print("100ms windows:",len(windows),"quiet:",sum(x < 200 for x in windows))
assert len(windows)==340 and min(windows)>200
PY
      cli 'core show channels count' | grep '^0 active channels'
    fi
  fi
  cli 'pjsip show channelstats' | sed -n '1,4p'
  echo BridgeReady
fi
if [[ "$mode" == register ]]; then
  for i in {1..35}; do
    status=$(cli 'pjsip show registrations')
    if grep -qw Registered <<<"$status"; then
      echo Registered
      if [[ "$bridge" == bridge ]]; then
        cli 'pjsip set logger on' >/dev/null
        originate_once "PJSIP/callio-out/sip:$destination@$host:5061;transport=tls" bridge-an s
        : > /root/auracall-media-result
        for ((j=1; j<=duration+75; j++)); do
          read -r uptime _ < /proc/uptime
          printf 'TICK %s %s %s\n' "$j" "$EPOCHREALTIME" "$uptime" >> /root/auracall-media-result
          channels=$(cli 'core show channels concise')
          if grep -q '^PJSIP/callio-out-.*!Ringing!' <<<"$channels"; then echo CallioRinging; fi
          cli 'pjsip show channelstats' | awk -v t="$j" '
            /an-agent-|callio-out-/ {
              printf "%s %s", t, (/an-agent-/ ? "An" : "Callio")
              for (k=3;k<=NF;k++) if ($k ~ /^([0-9.:%-]+|ulaw|alaw)$/) printf " %s",$k
              print ""
            }' >> /root/auracall-media-result || true
          if grep -q '^PJSIP/an-agent-.*!Up!' <<<"$channels"; then echo Bridged; fi
          if [[ -z "$channels" && "$j" -gt 2 && ! -e "$d/outgoing/start.call" ]]; then
            if cli 'core show channels count' | grep -q '^0 active channels'; then break; fi
          fi
          sleep 1
        done
        grep -Eo 'AURA_CALLIO_ANSWERED|AURA_RTP=(Callio|An):[0-9]*:[0-9]*:[0-9]*|AURA_RESULT=[A-Z]+' "$d/log" | sort -u | tee -a /root/auracall-media-result || true
        grep -E '^(INVITE-[1-6][0-9]{2}|Q850-[0-9]{1,3})$' "$d/log" | tee -a /root/auracall-media-result || true
        if grep -qi 'callio-out-.*is ringing' "$d/log"; then echo CallioRinging; fi
        if [[ "$j" -ge 39 ]]; then echo WaitLimit; fi
      fi
      exit 0
    fi
    if grep -qw Rejected <<<"$status"; then break; fi
    sleep 1
  done
  code=$(grep -Eio "(response|code|received)[^0-9]{0,16}[3-6][0-9]{2}([^0-9]|$)" "$d/log" | grep -Eo '[3-6][0-9]{2}' | tail -1 || true)
  if [[ -n "$code" ]]; then echo "SIP-$code"
  elif grep -Eqi 'certificate verification failed|TLS transport error|SSL_ERROR|connection refused' "$d/log"; then echo TransportError
  elif grep -Eqi 'failed to authenticate|authentication failed' "$d/log"; then echo AuthError
  elif grep -Eqi 'could not create an object|no objects found' "$d/log" || [[ "$status" != *callio-check* ]]; then echo ConfigError
  elif grep -qw Rejected <<<"$status"; then echo Rejected
  else echo Timeout; fi
  exit 1
fi
echo 'Local Asterisk test passed'
