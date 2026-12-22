#!/bin/bash
cd "$(dirname "$0")/.." || exit 1
umask 077
result=/root/auracall-check-result
echo Waiting > "$result"
echo 'Nhap mat khau nhanh Callio. Khong hien ky tu khi go. Nhan Enter mot lan.'
echo 'Chi kiem tra dang ky SIP, khong goi dien.'
bash asterisk/check.sh register | while IFS= read -r line; do
 case "$line" in
 SIP-[3-6][0-9][0-9]|Registered|Rejected|Connecting|InvalidInput|Timeout|TransportError|AuthError|ConfigError) echo "$line" > "$result";;
 esac
 echo "$line"
done
case "$(cat "$result")" in Waiting|Connecting) echo Failed > "$result";; esac
echo "Ket qua: $(cat "$result")"
read -rp "Nhan Enter de dong cua so." dummy
