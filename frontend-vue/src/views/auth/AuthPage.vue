<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useI18n } from 'vue-i18n';

const router = useRouter();

const { t } = useI18n();
const form = reactive({
  username: '',
  password: '',
});

const submitting = ref(false);

async function submit() {
  if (!form.username || !form.password) {
    ElMessage.error(t('auth.requiredFields'));
    return;
  }
  submitting.value = true;
  try {
    const body = new URLSearchParams({
      username: form.username,
      password: form.password,
    });
    const response = await fetch('/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      redirect: 'manual',
    });
    if (response.ok || response.type === 'opaqueredirect' || response.status === 0) {
      ElMessage.success(t('auth.signedIn'));
      router.push('/');
    } else if (response.status === 401 || response.status === 302) {
      ElMessage.error(t('auth.invalidCredentials'));
    } else {
      ElMessage.error(t('auth.loginFailedStatus', { status: response.status }));
    }
  } catch (e) {
    ElMessage.error(
      t('auth.loginFailed', { msg: e instanceof Error ? e.message : String(e) })
    );
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="auth-page">
    <div class="auth-card">
      <h2 class="auth-card__title">Kafbat UI</h2>
      <p class="auth-card__subtitle">{{ $t('auth.signInToContinue') }}</p>

      <el-form label-position="top" @submit.prevent="submit">
        <el-form-item :label="$t('common.username')">
          <el-input v-model="form.username" name="username" autocomplete="username" />
        </el-form-item>
        <el-form-item :label="$t('common.password')">
          <el-input
            v-model="form.password"
            type="password"
            name="password"
            autocomplete="current-password"
            show-password
          />
        </el-form-item>
        <el-button
          type="primary"
          native-type="submit"
          :loading="submitting"
          class="auth-card__submit"
        >
          {{ $t('auth.signIn') }}
        </el-button>
      </el-form>
    </div>
  </div>
</template>

<style scoped>
.auth-page {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--el-bg-color-page);
}
.auth-card {
  width: 380px;
  background: var(--el-bg-color);
  border: 1px solid var(--ui-hairline);
  border-radius: 12px;
  padding: 28px;
  box-shadow: var(--el-box-shadow-light);
}
.auth-card__title {
  margin: 0 0 4px;
  color: var(--el-text-color-primary);
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.auth-card__subtitle {
  margin: 0 0 16px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.auth-card__submit {
  width: 100%;
}
</style>