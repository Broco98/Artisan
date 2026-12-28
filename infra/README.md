# 운영 서버

`bybroco.com`을 운영하는 서버의 설정과 배포다. 왜 이렇게 했는지는 [docs/design/server.md](../docs/design/server.md)에 있다. 내 서버에 Artisan을 설치하려는 사람은 이 폴더가 필요 없다. [README의 설치](../README.md#설치)를 따른다.

## 한 번만 할 일

Ansible을 설치한다.

```bash
brew install ansible
```

`~/.ssh/config`에 서버를 적는다. 주소와 열쇠는 저장소에 넣지 않는다.

```text
Host artisan-prod
    HostName <서버의 고정 IPv4>
    User ubuntu
    IdentityFile ~/.ssh/artisan-prod-key.pem
    IdentitiesOnly yes
```

## 서버 설정

모두 `infra/ansible`에서 돌린다. 먼저 무엇이 바뀔지 본다. 서버는 바뀌지 않는다.

```bash
ansible-playbook setup.yml --check
```

SSH 설정이 바뀌는 때에는 다른 터미널에서 `ssh artisan-prod`로 접속을 하나 열어 둔 채 적용한다.

```bash
ansible-playbook setup.yml
```

같은 명령을 한 번 더 돌려 `changed=0`이 나오면 끝이다. 재부팅해야 한다고 나오면 아래로 재부팅하고 서버가 돌아올 때까지 기다린다. 그동안 블로그는 열리지 않는다.

```bash
ansible artisan-prod -m ansible.builtin.reboot
```

## 배포

새 버전을 내려면 `main`에 `v0.2.0` 같은 태그를 올리고, GitHub Actions의 "이미지"가 끝나기를 기다린다. 그다음 [`group_vars/artisan.yml`](ansible/group_vars/artisan.yml)의 `artisan_version`을 바꾸고 배포한다.

```bash
ansible-playbook deploy.yml
```

이미지를 받고, 백업하고, 바꾼 뒤 블로그가 열리는지 본다. 열리지 않으면 전에 돌던 버전으로 되돌린다. 되돌린 버전도 뜨지 않으면 백업을 되살리는 명령을 알려 준다.

처음 띄운 뒤에는 서버에서 비밀번호를 정하는 링크를 받는다. 한 번만 쓸 수 있는 링크이니 남에게 보이지 않는다.

```bash
ssh -t artisan-prod "sudo docker compose --project-directory /opt/artisan logs artisan | grep setup | tail -1"
```
