<?php
// Receives the enquiry form and emails it to the studio.
$to   = 'gamydesigns@gmail.com';
$from = 'website@gamyassociates.com'; // create this mailbox in Hostinger > Emails

header('Content-Type: application/json; charset=utf-8');
function done($code, $ok) { http_response_code($code); echo json_encode(['ok' => $ok]); exit; }

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') done(405, false);
if (!empty($_POST['website'])) done(200, true); // hidden field: only bots fill it in

function field($k, $max) {
  $v = $_POST[$k] ?? '';
  return is_string($v) ? trim(mb_substr($v, 0, $max)) : '';
}
function line($v) { return preg_replace('/[\r\n\t]+/', ' ', $v); } // no header injection

$name  = line(field('name', 80));
$last  = line(field('last_name', 80));
$full  = trim("$name $last");
$phone = line(field('phone', 20));
$email = line(field('email', 120));
$type  = line(field('type', 40));
$msg   = field('message', 3000);

if ($name === '' || !preg_match('/^[0-9+()\-\s]{6,20}$/', $phone)) done(422, false);
if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) done(422, false);

$subject = '=?UTF-8?B?' . base64_encode("Website enquiry: $type, $full") . '?=';
$body    = "Name: $full\nPhone: $phone\nEmail: " . ($email ?: 'not given') . "\nNeed: $type\n\n$msg\n";
$headers = ["From: Gamy Associates website <$from>", 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8'];
if ($email !== '') $headers[] = "Reply-To: $email";

$sent = mail($to, $subject, $body, implode("\r\n", $headers), "-f$from");
done($sent ? 200 : 500, $sent);
